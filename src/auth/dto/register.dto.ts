import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'client@cargo.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'securePassword123' })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiProperty({ example: 'Amina Ben Salah' })
  @IsString()
  fullName: string;

  @ApiPropertyOptional({ example: 'Acme Logistics' })
  @IsOptional()
  @IsString()
  company?: string;
}
