import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import {
  RiskAssessment,
  RiskAssessmentSchema
} from './schemas/risk-assessment.schema';
import {
  InsuranceRequest,
  InsuranceRequestSchema
} from '../insurance-requests/schemas/insurance-request.schema';
import { PremiumModule } from '../premium/premium.module';
import { RiskAssessmentController } from './risk-assessment.controller';
import { RiskAssessmentService } from './risk-assessment.service';

@Module({
  imports: [
    HttpModule,
    PremiumModule,
    MongooseModule.forFeature([
      { name: RiskAssessment.name, schema: RiskAssessmentSchema },
      { name: InsuranceRequest.name, schema: InsuranceRequestSchema }
    ])
  ],
  controllers: [RiskAssessmentController],
  providers: [RiskAssessmentService],
  exports: [RiskAssessmentService, MongooseModule]
})
export class RiskAssessmentModule {}
