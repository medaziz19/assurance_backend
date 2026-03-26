import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserRole } from '../users/schemas/user.schema';
import { CreateInsuranceRequestDto } from './dto/create-insurance-request.dto';
import { UpdateInsuranceRequestDto } from './dto/update-insurance-request.dto';
import {
  InsuranceRequest,
  InsuranceRequestDocument,
  RequestStatus
} from './schemas/insurance-request.schema';

@Injectable()
export class InsuranceRequestsService {
  private readonly logger = new Logger(InsuranceRequestsService.name);

  constructor(
    @InjectModel(InsuranceRequest.name)
    private readonly insuranceRequestModel: Model<InsuranceRequestDocument>
  ) {}

  async create(userId: string, dto: CreateInsuranceRequestDto): Promise<InsuranceRequest> {
    const departureDate = new Date(dto.departureDate);
    const arrivalDate = new Date(dto.arrivalDate);

    if (arrivalDate <= departureDate) {
      throw new BadRequestException('arrivalDate must be after departureDate');
    }

    const created = await this.insuranceRequestModel.create({
      ...dto,
      departureDate,
      arrivalDate,
      userId: new Types.ObjectId(userId),
      status: RequestStatus.PENDING
    });

    this.logger.log(`Created insurance request ${created.id} for user ${userId}`);
    return created;
  }

  async findAll(user: { sub: string; role: UserRole }): Promise<InsuranceRequest[]> {
    const filter =
      user.role === UserRole.ADMIN
        ? {}
        : {
            userId: Types.ObjectId.isValid(user.sub) ? new Types.ObjectId(user.sub) : user.sub
          };
    return this.insuranceRequestModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async findOne(requestId: string, user: { sub: string; role: UserRole }): Promise<InsuranceRequest> {
    const request = await this.insuranceRequestModel.findById(requestId).exec();
    if (!request) {
      throw new NotFoundException('Insurance request not found');
    }

    this.ensureOwnershipOrAdmin(request, user);
    return request;
  }

  async update(
    requestId: string,
    user: { sub: string; role: UserRole },
    dto: UpdateInsuranceRequestDto
  ): Promise<InsuranceRequest> {
    const request = await this.findOne(requestId, user);

    if (request.status !== RequestStatus.PENDING) {
      throw new ForbiddenException('Only pending requests can be updated');
    }

    if (dto.departureDate && dto.arrivalDate) {
      const departureDate = new Date(dto.departureDate);
      const arrivalDate = new Date(dto.arrivalDate);
      if (arrivalDate <= departureDate) {
        throw new BadRequestException('arrivalDate must be after departureDate');
      }
    }

    const updates = {
      ...dto,
      departureDate: dto.departureDate ? new Date(dto.departureDate) : request.departureDate,
      arrivalDate: dto.arrivalDate ? new Date(dto.arrivalDate) : request.arrivalDate
    };

    const updated = await this.insuranceRequestModel
      .findByIdAndUpdate(requestId, updates, {
        new: true,
        runValidators: true
      })
      .exec();

    if (!updated) {
      throw new NotFoundException('Insurance request not found');
    }

    this.logger.log(`Updated insurance request ${requestId}`);
    return updated;
  }

  async remove(requestId: string, user: { sub: string; role: UserRole }): Promise<{ message: string }> {
    const request = await this.findOne(requestId, user);

    if (request.status !== RequestStatus.PENDING) {
      throw new ForbiddenException('Only pending requests can be cancelled');
    }

    await this.insuranceRequestModel.findByIdAndDelete(requestId).exec();
    this.logger.log(`Deleted insurance request ${requestId}`);

    return { message: 'Insurance request cancelled successfully' };
  }

  async updateStatus(requestId: string, status: RequestStatus): Promise<InsuranceRequest> {
    const updated = await this.insuranceRequestModel
      .findByIdAndUpdate(requestId, { status }, { new: true })
      .exec();

    if (!updated) {
      throw new NotFoundException('Insurance request not found');
    }

    return updated;
  }

  private ensureOwnershipOrAdmin(
    request: InsuranceRequestDocument,
    user: { sub: string; role: UserRole }
  ): void {
    if (user.role === UserRole.ADMIN) {
      return;
    }

    if (request.userId.toString() !== user.sub) {
      throw new ForbiddenException('You do not have access to this insurance request');
    }
  }
}
