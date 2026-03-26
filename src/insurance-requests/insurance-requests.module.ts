import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  InsuranceRequest,
  InsuranceRequestSchema
} from './schemas/insurance-request.schema';
import { InsuranceRequestsController } from './insurance-requests.controller';
import { InsuranceRequestsService } from './insurance-requests.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: InsuranceRequest.name, schema: InsuranceRequestSchema }])
  ],
  controllers: [InsuranceRequestsController],
  providers: [InsuranceRequestsService],
  exports: [InsuranceRequestsService, MongooseModule]
})
export class InsuranceRequestsModule {}
