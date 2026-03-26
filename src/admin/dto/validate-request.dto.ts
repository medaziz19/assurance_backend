import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export enum ValidationAction {
  APPROVE = 'approve',
  REJECT = 'reject'
}

export class ValidateRequestDto {
  @ApiProperty({ enum: ValidationAction })
  @IsEnum(ValidationAction)
  action: ValidationAction;

  @ApiPropertyOptional({ example: 0.45 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  overrideRiskScore?: number;

  @ApiPropertyOptional({ example: 1750 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  overridePremium?: number;

  @ApiPropertyOptional({ example: 'Additional compliance documentation was verified.' })
  @IsOptional()
  @IsString()
  notes?: string;
}
