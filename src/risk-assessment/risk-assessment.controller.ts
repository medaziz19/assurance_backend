import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../shared/decorators/roles.decorator';
import { RolesGuard } from '../shared/guards/roles.guard';
import { RequestWithUser } from '../shared/interfaces/request-with-user.interface';
import { UserRole } from '../users/schemas/user.schema';
import { RiskAssessmentService } from './risk-assessment.service';

@ApiTags('Risk Assessment')
@ApiBearerAuth()
@Controller('risk')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RiskAssessmentController {
  constructor(private readonly riskAssessmentService: RiskAssessmentService) {}

  @Post('assess/:requestId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Call AI service and store risk assessment (admin only)' })
  async assessRequest(@Param('requestId') requestId: string) {
    return this.riskAssessmentService.assessRequest(requestId);
  }

  @Get('forecast/global')
  @ApiOperation({ summary: 'Get global risk forecast from AI service (authenticated users)' })
  async getGlobalForecast(@Query('horizonDays') horizonDays?: string) {
    const days = Number(horizonDays);
    const normalized = Number.isFinite(days) && days > 0 ? days : 30;
    return this.riskAssessmentService.getGlobalForecast(normalized);
  }

  @Post('forecast')
  @ApiOperation({ summary: 'Get risk forecast from AI service (authenticated users)' })
  async getForecast(@Body() payload: Record<string, any>) {
    return this.riskAssessmentService.getForecast(payload);
  }

  @Get('forecast/status')
  @ApiOperation({ summary: 'Get forecast model status from AI service (authenticated users)' })
  async getForecastStatus() {
    return this.riskAssessmentService.getForecastStatus();
  }

  @Get('gdelt-zones')
  @ApiOperation({ summary: 'Get global GDELT risk zones from AI service (authenticated users)' })
  async getGdeltZones(@Query('limit') limit?: string) {
    const normalized = Number(limit);
    return this.riskAssessmentService.getGdeltZones(Number.isFinite(normalized) ? normalized : undefined);
  }

  @Get(':requestId')
  @ApiOperation({ summary: 'Get risk assessment by insurance request id' })
  async getAssessment(@Param('requestId') requestId: string, @Req() req: RequestWithUser) {
    return this.riskAssessmentService.getAssessment(requestId, req.user);
  }
}
