import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  InsuranceRequest,
  InsuranceRequestDocument,
  RequestStatus
} from '../insurance-requests/schemas/insurance-request.schema';
import {
  RiskAssessment,
  RiskAssessmentDocument,
  RiskCategory
} from '../risk-assessment/schemas/risk-assessment.schema';
import {
  PremiumCalculation,
  PremiumCalculationDocument
} from '../premium/schemas/premium.schema';
import { RiskAssessmentService } from '../risk-assessment/risk-assessment.service';
import { PremiumService } from '../premium/premium.service';
import { ValidateRequestDto, ValidationAction } from './dto/validate-request.dto';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly riskAssessmentService: RiskAssessmentService,
    private readonly premiumService: PremiumService,
    @InjectModel(InsuranceRequest.name)
    private readonly insuranceRequestModel: Model<InsuranceRequestDocument>,
    @InjectModel(RiskAssessment.name)
    private readonly riskAssessmentModel: Model<RiskAssessmentDocument>,
    @InjectModel(PremiumCalculation.name)
    private readonly premiumModel: Model<PremiumCalculationDocument>
  ) {}

  async getPendingRequests(): Promise<InsuranceRequest[]> {
    return this.insuranceRequestModel
      .find({ status: RequestStatus.PENDING })
      .sort({ createdAt: 1 })
      .exec();
  }

  async validateRequest(requestId: string, dto: ValidateRequestDto): Promise<InsuranceRequest> {
    const request = await this.insuranceRequestModel.findById(requestId).exec();
    if (!request) {
      throw new NotFoundException('Insurance request not found');
    }

    if (dto.action === ValidationAction.REJECT) {
      request.status = RequestStatus.REJECTED;
      await request.save();
      this.logger.log(`Request ${requestId} rejected by admin`);
      return request;
    }

    if (![RequestStatus.PENDING, RequestStatus.ASSESSED].includes(request.status)) {
      throw new BadRequestException('Only pending or assessed requests can be approved');
    }

    let assessment = await this.riskAssessmentModel
      .findOne({ insuranceRequestId: new Types.ObjectId(requestId) })
      .exec();

    if (!assessment) {
      await this.riskAssessmentService.assessRequest(requestId);
      assessment = await this.riskAssessmentModel
        .findOne({ insuranceRequestId: new Types.ObjectId(requestId) })
        .exec();
    }

    if (!assessment) {
      throw new NotFoundException('Risk assessment not found after processing');
    }

    if (dto.overrideRiskScore !== undefined) {
      assessment.riskScore = dto.overrideRiskScore;
      assessment.riskCategory = this.resolveRiskCategory(dto.overrideRiskScore);
      await assessment.save();
    }

    const premium = await this.premiumService.calculateAndStore(
      requestId,
      assessment.riskScore,
      assessment.riskCategory
    );

    if (dto.overridePremium !== undefined) {
      await this.premiumModel
        .findByIdAndUpdate(premium._id, { totalPremium: dto.overridePremium })
        .exec();
    }

    request.status = RequestStatus.APPROVED;
    await request.save();

    this.logger.log(`Request ${requestId} approved by admin`);
    return request;
  }

  async getAnalytics(): Promise<Record<string, any>> {
    const [statusBreakdown, exposure, riskMetrics] = await Promise.all([
      this.insuranceRequestModel.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 }
          }
        }
      ]),
      this.insuranceRequestModel.aggregate([
        {
          $group: {
            _id: null,
            totalExposure: { $sum: '$cargoValue' },
            averageCargoValue: { $avg: '$cargoValue' }
          }
        }
      ]),
      this.riskAssessmentModel.aggregate([
        {
          $group: {
            _id: null,
            averageRiskScore: { $avg: '$riskScore' },
            highRiskCount: {
              $sum: {
                $cond: [{ $in: ['$riskCategory', [RiskCategory.HIGH, RiskCategory.CRITICAL]] }, 1, 0]
              }
            }
          }
        }
      ])
    ]);

    return {
      statusBreakdown,
      exposure: exposure[0] ?? {
        totalExposure: 0,
        averageCargoValue: 0
      },
      risk: riskMetrics[0] ?? {
        averageRiskScore: 0,
        highRiskCount: 0
      }
    };
  }

  async getForecast(): Promise<Record<string, any>> {
    return this.riskAssessmentService.getGlobalForecast();
  }

  private resolveRiskCategory(riskScore: number): RiskCategory {
    if (riskScore < 0.25) {
      return RiskCategory.LOW;
    }

    if (riskScore < 0.5) {
      return RiskCategory.MEDIUM;
    }

    if (riskScore < 0.75) {
      return RiskCategory.HIGH;
    }

    return RiskCategory.CRITICAL;
  }
}
