import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  InsuranceRequest,
  InsuranceRequestSchema
} from './schemas/insurance-request.schema';
import {
  RiskAssessment,
  RiskAssessmentSchema
} from '../risk-assessment/schemas/risk-assessment.schema';
import {
  PremiumCalculation,
  PremiumCalculationSchema
} from '../premium/schemas/premium.schema';
import { InsuranceRequestsController } from './insurance-requests.controller';
import { InsuranceRequestsService } from './insurance-requests.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: InsuranceRequest.name, schema: InsuranceRequestSchema },
      { name: RiskAssessment.name, schema: RiskAssessmentSchema },
      { name: PremiumCalculation.name, schema: PremiumCalculationSchema }
    ])
  ],
  controllers: [InsuranceRequestsController],
  providers: [InsuranceRequestsService],
  exports: [InsuranceRequestsService, MongooseModule]
})
export class InsuranceRequestsModule {}
