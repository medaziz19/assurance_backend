import {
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
    const aiServiceUrl = this.configService.get<string>('AI_SERVICE_URL');
    const payload: AiForecastRequest = {
      region: 'global',
      horizon_days: horizonDays,
      forecast_type: 'global'
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post<Record<string, any>>(`${aiServiceUrl}/forecast-risk`, payload)
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to fetch forecast data from AI service', error);
      throw new BadGatewayException('Unable to fetch forecast data from AI service');
    }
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

    return {
      cargo_value: insuranceRequest.cargoValue,
      transport_type: transportTypeMap[insuranceRequest.transportType] ?? 'road',
      origin: insuranceRequest.origin,
      destination: insuranceRequest.destination,
      origin_lat: insuranceRequest.originLat ?? 0,
      origin_lon: insuranceRequest.originLon ?? 0,
      destination_lat: insuranceRequest.destinationLat ?? 0,
      destination_lon: insuranceRequest.destinationLon ?? 0,
      departure_date: insuranceRequest.departureDate.toISOString().slice(0, 10),
      arrival_date: insuranceRequest.arrivalDate.toISOString().slice(0, 10),
      hazardous_materials: insuranceRequest.hazardousMaterials,
      temperature_controlled: insuranceRequest.temperatureControlled,
      include_geopolitical: true,
      include_weather: true
    };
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
