import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { InsuranceRequestsModule } from './insurance-requests/insurance-requests.module';
import { RiskAssessmentModule } from './risk-assessment/risk-assessment.module';
import { PremiumModule } from './premium/premium.module';
import { AdminModule } from './admin/admin.module';
import { ContractsModule } from './contracts/contracts.module';
import { ClaimsModule } from './claims/claims.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_URI')
      })
    }),
    AuthModule,
    UsersModule,
    InsuranceRequestsModule,
    RiskAssessmentModule,
    PremiumModule,
    AdminModule,
    ContractsModule,
    ClaimsModule
  ]
})
export class AppModule {}
