import { PartialType } from '@nestjs/swagger';
import { CreateInsuranceRequestDto } from './create-insurance-request.dto';

export class UpdateInsuranceRequestDto extends PartialType(CreateInsuranceRequestDto) {}
