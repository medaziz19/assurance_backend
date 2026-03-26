import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../shared/decorators/roles.decorator';
import { RolesGuard } from '../shared/guards/roles.guard';
import { UserRole } from '../users/schemas/user.schema';
import { AdminService } from './admin.service';
import { ValidateRequestDto } from './dto/validate-request.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('pending-requests')
  @ApiOperation({ summary: 'List all pending insurance requests' })
  async getPendingRequests() {
    return this.adminService.getPendingRequests();
  }

  @Post('validate/:requestId')
  @ApiOperation({ summary: 'Approve or reject insurance request with optional overrides' })
  async validateRequest(
    @Param('requestId') requestId: string,
    @Body() dto: ValidateRequestDto
  ) {
    return this.adminService.validateRequest(requestId, dto);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get portfolio analytics summary' })
  async getAnalytics() {
    return this.adminService.getAnalytics();
  }

  @Get('forecast')
  @ApiOperation({ summary: 'Get aggregated risk forecast trends from AI service' })
  async getForecast() {
    return this.adminService.getForecast();
  }
}
