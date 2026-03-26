import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min
} from 'class-validator';

export class CreateClaimDto {
  @ApiProperty({ example: '67e01f3ec4f8bcbf0fbe4f4c' })
  @IsMongoId()
  contratId: string;

  @ApiProperty({ example: 'accident' })
  @IsString()
  @MaxLength(100)
  typeSinistre: string;

  @ApiProperty({ example: 'Collision during unloading at destination' })
  @IsString()
  @MaxLength(2000)
  description: string;

  @ApiProperty({ example: '2026-02-10T13:15:00.000Z' })
  @IsDateString()
  dateSinistre: string;

  @ApiProperty({ example: 2500 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  montantEstime: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  photos?: string[];
}
