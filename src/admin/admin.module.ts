import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  InsuranceRequest,
  InsuranceRequestSchema
} from '../insurance-requests/schemas/insurance-request.schema';
import {
  RiskAssessment,
  RiskAssessmentSchema
} from '../risk-assessment/schemas/risk-assessment.schema';
import {
  PremiumCalculation,
  PremiumCalculationSchema
} from '../premium/schemas/premium.schema';
import { RiskAssessmentModule } from '../risk-assessment/risk-assessment.module';
import { PremiumModule } from '../premium/premium.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [
    forwardRef(() => RiskAssessmentModule),
    PremiumModule,
    MongooseModule.forFeature([
      { name: InsuranceRequest.name, schema: InsuranceRequestSchema },
      { name: RiskAssessment.name, schema: RiskAssessmentSchema },
      { name: PremiumCalculation.name, schema: PremiumCalculationSchema }
    ])
  ],
  controllers: [AdminController],
  providers: [AdminService]
})
export class AdminModule {}
