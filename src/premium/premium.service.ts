import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserRole } from '../users/schemas/user.schema';
import {
  InsuranceRequest,
  InsuranceRequestDocument
} from '../insurance-requests/schemas/insurance-request.schema';
import { PREMIUM_BASE_RATE } from '../shared/constants/app.constants';
import {
  PremiumCalculation,
  PremiumCalculationDocument
} from './schemas/premium.schema';
import { RiskCategory } from '../risk-assessment/schemas/risk-assessment.schema';
import {
  RiskAssessment,
  RiskAssessmentDocument
} from '../risk-assessment/schemas/risk-assessment.schema';

@Injectable()
export class PremiumService {
  constructor(
    @InjectModel(PremiumCalculation.name)
    private readonly premiumModel: Model<PremiumCalculationDocument>,
    @InjectModel(InsuranceRequest.name)
    private readonly insuranceRequestModel: Model<InsuranceRequestDocument>,
    @InjectModel(RiskAssessment.name)
    private readonly riskAssessmentModel: Model<RiskAssessmentDocument>
  ) {}

  async calculateAndStore(
    requestId: string,
    riskScoreInput?: number,
    riskCategoryInput?: RiskCategory
  ): Promise<PremiumCalculationDocument> {
    const insuranceRequest = await this.insuranceRequestModel.findById(requestId).exec();
    if (!insuranceRequest) {
      throw new NotFoundException('Insurance request not found');
    }

    let riskScore = riskScoreInput;
    let riskCategory = riskCategoryInput;

    if (riskScore === undefined || !riskCategory) {
      const assessment = await this.riskAssessmentModel
        .findOne({ insuranceRequestId: new Types.ObjectId(requestId) })
        .exec();

      if (!assessment) {
        throw new NotFoundException('Risk assessment is required before premium calculation');
      }

      riskScore = assessment.riskScore;
      riskCategory = assessment.riskCategory;
    }

    const durationDays = Math.max(
      1,
      Math.ceil(
        (insuranceRequest.arrivalDate.getTime() - insuranceRequest.departureDate.getTime()) /
          (1000 * 60 * 60 * 24)
      )
    );

    const basePremium = insuranceRequest.cargoValue * PREMIUM_BASE_RATE * (durationDays / 365);
    const riskMultiplier = 1 + riskScore * 2;
    const totalPremium = basePremium * riskMultiplier;

    const deductibles = this.buildDeductibles(totalPremium, riskCategory);
    const coverageOptions = this.buildCoverageOptions(insuranceRequest.cargoValue, riskCategory);

    const premium = await this.premiumModel
      .findOneAndUpdate(
        { insuranceRequestId: insuranceRequest._id },
        {
          insuranceRequestId: insuranceRequest._id,
          basePremium,
          riskMultiplier,
          totalPremium,
          deductibles,
          coverageOptions
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true
        }
      )
      .exec();

    return premium;
  }

  async getPremium(
    requestId: string,
    user: { sub: string; role: UserRole }
  ): Promise<PremiumCalculationDocument> {
    const insuranceRequest = await this.insuranceRequestModel.findById(requestId).exec();
    if (!insuranceRequest) {
      throw new NotFoundException('Insurance request not found');
    }

    if (
      user.role !== UserRole.ADMIN &&
      insuranceRequest.userId.toString() !== user.sub
    ) {
      throw new ForbiddenException('You do not have access to this premium calculation');
    }

    const premium = await this.premiumModel
      .findOne({ insuranceRequestId: new Types.ObjectId(requestId) })
      .exec();

    if (!premium) {
      throw new NotFoundException('Premium calculation not found');
    }

    return premium;
  }

  private buildDeductibles(totalPremium: number, category: RiskCategory): Record<string, number> {
    const factor =
      category === RiskCategory.LOW
        ? 0.8
        : category === RiskCategory.MEDIUM
          ? 1
          : category === RiskCategory.HIGH
            ? 1.3
            : 1.7;

    return {
      low: Number((totalPremium * 0.25 * factor).toFixed(2)),
      standard: Number((totalPremium * 0.5 * factor).toFixed(2)),
      high: Number((totalPremium * 0.75 * factor).toFixed(2))
    };
  }

  private buildCoverageOptions(cargoValue: number, category: RiskCategory): Record<string, number> {
    const categoryFactor =
      category === RiskCategory.LOW
        ? 1
        : category === RiskCategory.MEDIUM
          ? 0.95
          : category === RiskCategory.HIGH
            ? 0.9
            : 0.85;

    return {
      basicCoverageLimit: Number((cargoValue * 0.7 * categoryFactor).toFixed(2)),
      standardCoverageLimit: Number((cargoValue * 0.9 * categoryFactor).toFixed(2)),
      premiumCoverageLimit: Number((cargoValue * 1.1 * categoryFactor).toFixed(2))
    };
  }
}
