import { Module } from '@nestjs/common';
import { InsuranceRequestsModule } from '../insurance-requests/insurance-requests.module';
import { ContractsController } from './contracts.controller';

@Module({
  imports: [InsuranceRequestsModule],
  controllers: [ContractsController]
})
export class ContractsModule {}
