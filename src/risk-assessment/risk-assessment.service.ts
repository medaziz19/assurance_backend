import {
  BadRequestException,
  BadGatewayException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { InjectModel } from '@nestjs/mongoose';
import { firstValueFrom } from 'rxjs';
import { Model, Types } from 'mongoose';
import { UserRole } from '../users/schemas/user.schema';
import {
  InsuranceRequest,
  InsuranceRequestDocument,
  RequestStatus
} from '../insurance-requests/schemas/insurance-request.schema';
import { PremiumService } from '../premium/premium.service';
import {
  RiskAssessment,
  RiskAssessmentDocument,
  RiskCategory
} from './schemas/risk-assessment.schema';
import {
  AiForecastRequest,
  AiRiskPredictRequest,
  AiRiskPredictResponse,
  NormalizedRiskAssessment
} from './contracts/ai-risk.contract';

@Injectable()
export class RiskAssessmentService {
  private readonly logger = new Logger(RiskAssessmentService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly premiumService: PremiumService,
    @InjectModel(RiskAssessment.name)
    private readonly riskAssessmentModel: Model<RiskAssessmentDocument>,
    @InjectModel(InsuranceRequest.name)
    private readonly insuranceRequestModel: Model<InsuranceRequestDocument>
  ) {}

  async assessRequest(requestId: string): Promise<RiskAssessment> {
    const insuranceRequest = await this.insuranceRequestModel.findById(requestId).exec();
    if (!insuranceRequest) {
      throw new NotFoundException('Insurance request not found');
    }

    return this.assessAndPersist(insuranceRequest);
  }

  async getAssessment(requestId: string, user: { sub: string; role: UserRole }): Promise<RiskAssessment> {
    const insuranceRequest = await this.insuranceRequestModel.findById(requestId).exec();
    if (!insuranceRequest) {
      throw new NotFoundException('Insurance request not found');
    }

    if (
      user.role !== UserRole.ADMIN &&
      insuranceRequest.userId.toString() !== user.sub
    ) {
      throw new ForbiddenException('You do not have access to this risk assessment');
    }

    const assessment = await this.riskAssessmentModel
      .findOne({ insuranceRequestId: new Types.ObjectId(requestId) })
      .exec();

    if (assessment) {
      return assessment;
    }

    // Auto-trigger AI assessment for the owner/admin when none exists yet.
    return this.assessAndPersist(insuranceRequest);
  }

  private async assessAndPersist(
    insuranceRequest: InsuranceRequestDocument
  ): Promise<RiskAssessment> {
    const aiResponse = await this.callRiskPredictionService(insuranceRequest);

    const assessment = await this.riskAssessmentModel
      .findOneAndUpdate(
        { insuranceRequestId: insuranceRequest._id },
        {
          insuranceRequestId: insuranceRequest._id,
          ...aiResponse
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true
        }
      )
      .exec();

    if (insuranceRequest.status === RequestStatus.PENDING) {
      insuranceRequest.status = RequestStatus.ASSESSED;
      await insuranceRequest.save();
    }

    await this.premiumService.calculateAndStore(
      insuranceRequest.id,
      aiResponse.riskScore,
      aiResponse.riskCategory
    );

    this.logger.log(
      `Risk assessed for request ${insuranceRequest.id} with score ${aiResponse.riskScore}`
    );
    return assessment;
  }

  async getGlobalForecast(horizonDays = 30): Promise<Record<string, any>> {
    return this.getForecast({
      region: 'global',
      horizonDays,
      forecastType: 'global'
    });
  }

  async getForecast(payload: Record<string, any>): Promise<Record<string, any>> {
    const aiServiceUrl = this.configService.get<string>('AI_SERVICE_URL');
    const aiPayload: AiForecastRequest = {
      region: payload.region || 'global',
      route_pattern: this.normalizeRoutePattern(payload.routePattern),
      origin_lat: this.optionalNumber(payload.originLat ?? payload.origin_lat),
      origin_lon: this.optionalNumber(payload.originLon ?? payload.origin_lon),
      destination_lat: this.optionalNumber(payload.destinationLat ?? payload.destination_lat),
      destination_lon: this.optionalNumber(payload.destinationLon ?? payload.destination_lon),
      horizon_days: this.normalizeHorizon(payload.horizonDays ?? payload.horizon_days),
      forecast_type: payload.forecastType || payload.forecast_type || 'global',
      include_weather: payload.includeWeather ?? payload.include_weather ?? true,
      include_geopolitical: payload.includeGeopolitical ?? payload.include_geopolitical ?? true
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post<Record<string, any>>(`${aiServiceUrl}/forecast-risk`, aiPayload)
      );

      const aiData = response.data;
      return this.normalizeForecastResponse(aiData);
    } catch (error) {
      this.logger.error('Failed to fetch forecast data from AI service', error);
      throw new BadGatewayException('Unable to fetch forecast data from AI service');
    }
  }

  async getForecastStatus(): Promise<Record<string, any>> {
    const aiServiceUrl = this.configService.get<string>('AI_SERVICE_URL');

    try {
      const response = await firstValueFrom(
        this.httpService.get<Record<string, any>>(`${aiServiceUrl}/health`)
      );
      return this.normalizeForecastStatus(response.data);
    } catch (error) {
      this.logger.error('Failed to fetch forecast model status from AI service', error);
      throw new BadGatewayException('Unable to fetch forecast model status from AI service');
    }
  }

  async getGdeltZones(limit = 12): Promise<Record<string, any>> {
    const aiServiceUrl = this.configService.get<string>('AI_SERVICE_URL');
    const normalizedLimit = Math.max(1, Math.min(25, Math.round(Number(limit) || 12)));

    try {
      const response = await firstValueFrom(
        this.httpService.get<Record<string, any>>(`${aiServiceUrl}/gdelt-risk-zones`, {
          params: { limit: normalizedLimit }
        })
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to fetch GDELT risk zones from AI service', error);
      throw new BadGatewayException('Unable to fetch GDELT risk zones from AI service');
    }
  }

  private normalizeHorizon(value: unknown): number {
    const days = Number(value);
    if (!Number.isFinite(days)) {
      return 30;
    }
    return Math.max(1, Math.min(365, Math.round(days)));
  }

  private optionalNumber(value: unknown): number | undefined {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : undefined;
  }

  private normalizeRoutePattern(value: unknown): { origin: string; destination: string } | undefined {
    if (!value) {
      return undefined;
    }
    if (typeof value === 'object') {
      const pattern = value as Record<string, unknown>;
      const origin = String(pattern.origin || '').trim();
      const destination = String(pattern.destination || '').trim();
      return origin && destination ? { origin, destination } : undefined;
    }
    const [origin, destination] = String(value)
      .split(/->| to |-/i)
      .map((part) => part.trim())
      .filter(Boolean);
    return origin && destination ? { origin, destination } : undefined;
  }

  private normalizeForecastResponse(aiData: Record<string, any>): Record<string, any> {
    const forecastData = aiData.forecast || {};
    const dates = forecastData.dates || [];
    const mean = forecastData.mean || [];
    const lower90 = forecastData.lower_90 || [];
    const upper90 = forecastData.upper_90 || [];
    const volatility = forecastData.volatility || [];

    // Build series array with proper naming
    const series = dates.map((date: string, index: number) => ({
      date,
      mean: mean[index] ?? 0,
      lower90: lower90[index] ?? 0,
      upper90: upper90[index] ?? 0,
      volatility: volatility[index] ?? 0,
    }));

    // Transform Monte Carlo metrics to frontend-expected format
    const mcData = aiData.monte_carlo || {};
    const monteCarlo = {
      var: mcData.var_95 ?? 0,
      es: mcData.expected_shortfall_95 ?? 0,
      extremeProbability: mcData.extreme_probability ?? 0,
      percentiles: mcData.percentiles || {},
    };

    return {
      series,
      monteCarlo,
      trendDirection: this.normalizeTrendDirection(aiData.trend_direction),
      volatilityClustered: aiData.volatility_clustering || false,
      forecastScope: aiData.forecast_scope || 'global',
      scopeDataPoints: Number(aiData.scope_data_points ?? 0),
      externalSignals: aiData.external_signals || {},
    };
  }

  private normalizeTrendDirection(value: unknown): 'upward' | 'downward' | 'stable' {
    switch (String(value || '').toLowerCase()) {
      case 'increasing':
      case 'upward':
        return 'upward';
      case 'decreasing':
      case 'downward':
        return 'downward';
      default:
        return 'stable';
    }
  }

  private normalizeForecastStatus(aiData: Record<string, any>): Record<string, any> {
    const status = aiData.forecast_model_status || {};
    return {
      chronosLoaded: Boolean(aiData.chronos_loaded ?? status.chronos_loaded),
      garchLoaded: Boolean(aiData.garch_loaded ?? status.garch_loaded),
      modelLoaded: Boolean(aiData.model_loaded),
      dataPoints: Number(aiData.data_points ?? 0),
      reportAvailable: Boolean(status.report_available),
      quality: status.quality || 'not_evaluated',
      chronosModelName: status.chronos_model_name,
      chronosPipeline: status.chronos_pipeline,
      generatedAt: status.generated_at,
      horizonDays: status.horizon_days,
      windows: status.windows,
      lastBacktestMae: status.last_backtest_mae,
      bestBaselineMae: status.best_baseline_mae,
      intervalCoverage90: status.interval_coverage_90,
      monteCarloValid: Boolean(status.monte_carlo_valid),
    };
  }

  private async callRiskPredictionService(
    insuranceRequest: InsuranceRequestDocument
  ): Promise<NormalizedRiskAssessment> {
    const aiServiceUrl = this.configService.get<string>('AI_SERVICE_URL');
    const payload = this.toAiRiskPredictRequest(insuranceRequest);

    try {
      const response = await firstValueFrom(
        this.httpService.post<AiRiskPredictResponse>(`${aiServiceUrl}/predict-risk`, payload)
      );

      return this.normalizeAiResponse(response.data);
    } catch (error) {
      this.logger.error(
        `Failed to call AI risk service for request ${insuranceRequest.id}`,
        error
      );
      throw new BadGatewayException('Unable to calculate risk with external AI service');
    }
  }

  private toAiRiskPredictRequest(
    insuranceRequest: InsuranceRequestDocument
  ): AiRiskPredictRequest {
    const transportTypeMap: Record<string, AiRiskPredictRequest['transport_type']> = {
      maritime: 'maritime',
      aerienne: 'air',
      terrestre: 'road'
    };

    const originLat = insuranceRequest.originLat;
    const originLon = insuranceRequest.originLon;
    const destinationLat = insuranceRequest.destinationLat;
    const destinationLon = insuranceRequest.destinationLon;

    if (
      originLat == null ||
      originLon == null ||
      destinationLat == null ||
      destinationLon == null
    ) {
      throw new BadRequestException(
        'originLat, originLon, destinationLat, and destinationLon are required for AI risk assessment'
      );
    }

    if (!this.isValidLatitude(originLat) || !this.isValidLatitude(destinationLat)) {
      throw new BadRequestException('Latitude must be between -90 and 90');
    }

    if (!this.isValidLongitude(originLon) || !this.isValidLongitude(destinationLon)) {
      throw new BadRequestException('Longitude must be between -180 and 180');
    }

    if (
      (originLat === 0 && originLon === 0) ||
      (destinationLat === 0 && destinationLon === 0)
    ) {
      throw new BadRequestException(
        'Coordinates cannot be the default 0,0. Provide real origin and destination coordinates.'
      );
    }

    return {
      cargo_value: insuranceRequest.cargoValue,
      cargo_type: insuranceRequest.cargoType,
      product_category: insuranceRequest.productCategory,
      weight_mt: insuranceRequest.weightMt,
      carrier_reliability_score: insuranceRequest.carrierReliabilityScore,
      transport_type: transportTypeMap[insuranceRequest.transportType] ?? 'road',
      origin: insuranceRequest.origin,
      destination: insuranceRequest.destination,
      origin_lat: originLat,
      origin_lon: originLon,
      destination_lat: destinationLat,
      destination_lon: destinationLon,
      departure_date: insuranceRequest.departureDate.toISOString().slice(0, 10),
      arrival_date: insuranceRequest.arrivalDate.toISOString().slice(0, 10),
      hazardous_materials: insuranceRequest.hazardousMaterials,
      temperature_controlled: insuranceRequest.temperatureControlled,
      include_geopolitical: true,
      include_weather: true
    };
  }

  private isValidLatitude(value: number): boolean {
    return value >= -90 && value <= 90;
  }

  private isValidLongitude(value: number): boolean {
    return value >= -180 && value <= 180;
  }

  private normalizeAiResponse(response: AiRiskPredictResponse): NormalizedRiskAssessment {
    const category = this.normalizeRiskCategory(response.risk_category);
    const breakdown = response.risk_breakdown ?? {};

    return {
      riskScore: response.risk_score,
      riskCategory: category,
      predictedIncidents: response.predicted_incidents,
      confidenceScore: response.confidence_score,
      geopoliticalRisk: breakdown.geopolitical,
      weatherRisk: breakdown.weather,
      routeRisk: breakdown.route,
      forecastData: {
        forecastVolatility: response.forecast_volatility,
        monteCarlo: response.monte_carlo,
        premium: response.premium,
        timestamp: response.timestamp
      }
    };
  }

  private normalizeRiskCategory(category: string): RiskCategory {
    switch ((category || '').toLowerCase()) {
      case 'low':
        return RiskCategory.LOW;
      case 'medium':
        return RiskCategory.MEDIUM;
      case 'high':
        return RiskCategory.HIGH;
      case 'critical':
        return RiskCategory.CRITICAL;
      default:
        return RiskCategory.MEDIUM;
    }
  }
}
