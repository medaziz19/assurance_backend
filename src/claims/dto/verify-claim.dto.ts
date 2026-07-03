import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator';

export enum ClaimVerificationCheck {
  VESSEL_PARTICULARS = 'vessel_particulars',
  POSITION_ROUTE = 'position_route',
  INSPECTION = 'inspection',
  WEATHER = 'weather',
  OWNERSHIP = 'ownership'
}

export class VerifyClaimDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  vesselImo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  vesselMmsi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  vesselName?: string;

  @IsDateString()
  incidentDateTime: string;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  incidentLatitude: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  incidentLongitude: number;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  reportedLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  voyageOrigin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  voyageDestination?: string;

  @IsOptional()
  @IsDateString()
  departureDate?: string;

  @IsOptional()
  @IsDateString()
  arrivalDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  claimedWeatherCondition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  analystNotes?: string;

  @IsOptional()
  @IsBoolean()
  forceRefresh?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(ClaimVerificationCheck, { each: true })
  requestedChecks?: ClaimVerificationCheck[];

  @ValidateIf((dto: VerifyClaimDto) => !dto.vesselImo && !dto.vesselMmsi && !dto.vesselName)
  @IsString()
  @MaxLength(180)
  vesselHint?: string;
}
