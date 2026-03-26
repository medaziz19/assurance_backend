import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  PremiumCalculation,
  PremiumCalculationSchema
} from './schemas/premium.schema';
import {
  InsuranceRequest,
  InsuranceRequestSchema
} from '../insurance-requests/schemas/insurance-request.schema';
import {
  RiskAssessment,
  RiskAssessmentSchema
} from '../risk-assessment/schemas/risk-assessment.schema';
import { PremiumController } from './premium.controller';
import { PremiumService } from './premium.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PremiumCalculation.name, schema: PremiumCalculationSchema },
      { name: InsuranceRequest.name, schema: InsuranceRequestSchema },
      { name: RiskAssessment.name, schema: RiskAssessmentSchema }
    ])
  ],
  controllers: [PremiumController],
  providers: [PremiumService],
  exports: [PremiumService, MongooseModule]
})
export class PremiumModule {}
