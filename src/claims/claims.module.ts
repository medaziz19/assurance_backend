import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import { InsuranceRequestsModule } from '../insurance-requests/insurance-requests.module';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';
import { Claim, ClaimSchema } from './schemas/claim.schema';

@Module({
  imports: [
    HttpModule,
    InsuranceRequestsModule,
    MongooseModule.forFeature([{ name: Claim.name, schema: ClaimSchema }])
  ],
  controllers: [ClaimsController],
  providers: [ClaimsService]
})
export class ClaimsModule {}
