import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../shared/decorators/roles.decorator';
import { RolesGuard } from '../shared/guards/roles.guard';
import { RequestWithUser } from '../shared/interfaces/request-with-user.interface';
import { UserRole } from '../users/schemas/user.schema';
import { PremiumService } from './premium.service';

@ApiTags('Premium')
@ApiBearerAuth()
@Controller('premium')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PremiumController {
  constructor(private readonly premiumService: PremiumService) {}

  @Post('calculate/:requestId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Calculate premium for a request (admin only)' })
  async calculate(@Param('requestId') requestId: string) {
    return this.premiumService.calculateAndStore(requestId);
  }

  @Get(':requestId')
  @ApiOperation({ summary: 'Get premium calculation for a request' })
  async getPremium(@Param('requestId') requestId: string, @Req() req: RequestWithUser) {
    return this.premiumService.getPremium(requestId, req.user);
  }
}
