import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../shared/decorators/roles.decorator';
import { RolesGuard } from '../shared/guards/roles.guard';
import { RequestWithUser } from '../shared/interfaces/request-with-user.interface';
import { UserRole } from '../users/schemas/user.schema';
import { ClaimsService } from './claims.service';
import { CreateClaimDto } from './dto/create-claim.dto';
import { VerifyClaimDto } from './dto/verify-claim.dto';

@ApiTags('Claims')
@ApiBearerAuth()
@Controller('claims')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Post('upload')
  @UseInterceptors(
    FilesInterceptor('photos', 20, {
      storage: diskStorage({
        destination: (
          _req: Request,
          _file: Express.Multer.File,
          cb: (error: Error | null, destination: string) => void
        ) => {
          const uploadDir = join(process.cwd(), 'uploads', 'claims');
          mkdirSync(uploadDir, { recursive: true });
          cb(null, uploadDir);
        },
        filename: (
          _req: Request,
          file: Express.Multer.File,
          cb: (error: Error | null, filename: string) => void
        ) => {
          const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
          const extension = extname(safeName) || '.jpg';
          cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
        }
      })
    })
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload claim photos and return persisted URLs' })
  uploadPhotos(@Req() req: RequestWithUser, @UploadedFiles() files: Express.Multer.File[]) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const urls = (files ?? []).map((file) => `${baseUrl}/uploads/claims/${file.filename}`);

    return { urls };
  }

  @Post()
  @ApiOperation({ summary: 'Create a new claim' })
  create(@Req() req: RequestWithUser, @Body() dto: CreateClaimDto) {
    return this.claimsService.create(req.user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List claims for current user or all for admin' })
  findAll(@Req() req: RequestWithUser, @Query('contractId') contractId?: string) {
    return this.claimsService.findAll(req.user, contractId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get claim details' })
  findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.claimsService.findOne(id, req.user);
  }

  @Post(':id/verify')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Verify a claim with external vessel and weather checks (admin only)' })
  verify(@Param('id') id: string, @Req() req: RequestWithUser, @Body() dto: VerifyClaimDto) {
    return this.claimsService.verifyClaim(id, req.user, dto);
  }
}
