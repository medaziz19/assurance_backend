import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../shared/guards/roles.guard';
import { RequestWithUser } from '../shared/interfaces/request-with-user.interface';
import { CreateInsuranceRequestDto } from './dto/create-insurance-request.dto';
import { UpdateInsuranceRequestDto } from './dto/update-insurance-request.dto';
import { InsuranceRequestsService } from './insurance-requests.service';

@ApiTags('Insurance Requests')
@ApiBearerAuth()
@Controller('requests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InsuranceRequestsController {
  constructor(private readonly insuranceRequestsService: InsuranceRequestsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new insurance request' })
  async create(@Req() req: RequestWithUser, @Body() dto: CreateInsuranceRequestDto) {
    return this.insuranceRequestsService.create(req.user.sub, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List insurance requests for user or all for admin' })
  async findAll(
    @Req() req: RequestWithUser,
    @Query('status') status?: string,
    @Query('transportType') transportType?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string
  ) {
    return this.insuranceRequestsService.findAll(req.user, {
      status,
      transportType,
      fromDate,
      toDate
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get insurance request details' })
  async findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.insuranceRequestsService.findOne(id, req.user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a pending insurance request' })
  async update(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
    @Body() dto: UpdateInsuranceRequestDto
  ) {
    return this.insuranceRequestsService.update(id, req.user, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Cancel a pending insurance request' })
  async remove(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.insuranceRequestsService.remove(id, req.user);
  }
}
