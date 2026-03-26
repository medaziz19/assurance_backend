import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString
} from 'class-validator';
import { Type } from 'class-transformer';
import { TransportType } from '../schemas/insurance-request.schema';

export class CreateInsuranceRequestDto {
  @ApiProperty({ example: 'Electronics' })
  @IsString()
  cargoType: string;

  @ApiProperty({ example: 50000 })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  cargoValue: number;

  @ApiProperty({ example: 'Tunis Port' })
  @IsString()
  origin: string;

  @ApiProperty({ example: 'Marseille Port' })
  @IsString()
  destination: string;

  @ApiPropertyOptional({ example: 36.8008 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  originLat?: number;

  @ApiPropertyOptional({ example: 10.18 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  originLon?: number;

  @ApiPropertyOptional({ example: 43.2965 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  destinationLat?: number;

  @ApiPropertyOptional({ example: 5.3698 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  destinationLon?: number;

  @ApiProperty({ enum: TransportType })
  @IsEnum(TransportType)
  transportType: TransportType;

  @ApiProperty({ example: '2026-05-01T00:00:00.000Z' })
  @IsDateString()
  departureDate: string;

  @ApiProperty({ example: '2026-05-10T00:00:00.000Z' })
  @IsDateString()
  arrivalDate: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  hazardousMaterials?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  temperatureControlled?: boolean;
}
