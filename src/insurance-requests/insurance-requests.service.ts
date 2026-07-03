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
  TransportType,
  RequestStatus
} from './schemas/insurance-request.schema';
import {
  RiskAssessment,
  RiskAssessmentDocument
} from '../risk-assessment/schemas/risk-assessment.schema';
import {
  PremiumCalculation,
  PremiumCalculationDocument
} from '../premium/schemas/premium.schema';

type RequestFilters = {
  status?: string;
  transportType?: string;
  fromDate?: string;
  toDate?: string;
};

@Injectable()
export class InsuranceRequestsService {
  private readonly logger = new Logger(InsuranceRequestsService.name);

  constructor(
    @InjectModel(InsuranceRequest.name)
    private readonly insuranceRequestModel: Model<InsuranceRequestDocument>,
    @InjectModel(RiskAssessment.name)
    private readonly riskAssessmentModel: Model<RiskAssessmentDocument>,
    @InjectModel(PremiumCalculation.name)
    private readonly premiumModel: Model<PremiumCalculationDocument>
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

  async findAll(
    user: { sub: string; role: UserRole },
    filters: RequestFilters = {}
  ): Promise<Record<string, any>[]> {
    const filter: Record<string, any> =
      user.role === UserRole.ADMIN
        ? {}
        : {
            userId: Types.ObjectId.isValid(user.sub) ? new Types.ObjectId(user.sub) : user.sub
          };

    if (filters.status && Object.values(RequestStatus).includes(filters.status as RequestStatus)) {
      filter.status = filters.status;
    }

    if (
      filters.transportType &&
      Object.values(TransportType).includes(filters.transportType as TransportType)
    ) {
      filter.transportType = filters.transportType;
    }

    if (filters.fromDate || filters.toDate) {
      filter.createdAt = {};
      if (filters.fromDate) {
        filter.createdAt.$gte = new Date(filters.fromDate);
      }
      if (filters.toDate) {
        const to = new Date(filters.toDate);
        to.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = to;
      }
    }

    const requests = await this.insuranceRequestModel
      .find(filter)
      .populate('userId', 'fullName email company')
      .sort({ createdAt: -1 })
      .exec();

    return this.enrichRequests(requests);
  }

  async findOne(requestId: string, user: { sub: string; role: UserRole }): Promise<Record<string, any>> {
    const request = await this.insuranceRequestModel
      .findById(requestId)
      .populate('userId', 'fullName email company')
      .exec();
    if (!request) {
      throw new NotFoundException('Insurance request not found');
    }

    this.ensureOwnershipOrAdmin(request, user);
    return this.enrichRequest(request);
  }

  async update(
    requestId: string,
    user: { sub: string; role: UserRole },
    dto: UpdateInsuranceRequestDto
  ): Promise<InsuranceRequest> {
    const request = await this.findOneDocument(requestId, user);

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
    const request = await this.findOneDocument(requestId, user);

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

  private async findOneDocument(
    requestId: string,
    user: { sub: string; role: UserRole }
  ): Promise<InsuranceRequestDocument> {
    const request = await this.insuranceRequestModel.findById(requestId).exec();
    if (!request) {
      throw new NotFoundException('Insurance request not found');
    }

    this.ensureOwnershipOrAdmin(request, user);
    return request;
  }

  private async enrichRequests(requests: InsuranceRequestDocument[]): Promise<Record<string, any>[]> {
    const requestIds = requests.map((request) => request._id as Types.ObjectId);
    const [assessments, premiums] = await Promise.all([
      this.riskAssessmentModel.find({ insuranceRequestId: { $in: requestIds } }).exec(),
      this.premiumModel.find({ insuranceRequestId: { $in: requestIds } }).exec()
    ]);

    const assessmentsByRequestId = new Map(
      assessments.map((assessment) => [assessment.insuranceRequestId.toString(), assessment])
    );
    const premiumsByRequestId = new Map(
      premiums.map((premium) => [premium.insuranceRequestId.toString(), premium])
    );

    return requests.map((request) =>
      this.toResponse(
        request,
        assessmentsByRequestId.get((request._id as Types.ObjectId).toString()),
        premiumsByRequestId.get((request._id as Types.ObjectId).toString())
      )
    );
  }

  private async enrichRequest(request: InsuranceRequestDocument): Promise<Record<string, any>> {
    const [assessment, premium] = await Promise.all([
      this.riskAssessmentModel.findOne({ insuranceRequestId: request._id }).exec(),
      this.premiumModel.findOne({ insuranceRequestId: request._id }).exec()
    ]);

    return this.toResponse(request, assessment ?? undefined, premium ?? undefined);
  }

  private toResponse(
    request: InsuranceRequestDocument,
    assessment?: RiskAssessmentDocument,
    premium?: PremiumCalculationDocument
  ): Record<string, any> {
    const raw = request.toObject({ virtuals: true }) as Record<string, any>;
    const user = raw.userId && typeof raw.userId === 'object' ? raw.userId : null;
    const id = raw.id ?? raw._id?.toString();

    return {
      ...raw,
      id,
      _id: id,
      userId: user?._id?.toString?.() ?? raw.userId?.toString?.() ?? raw.userId,
      clientName: user?.fullName ?? user?.company ?? user?.email,
      clientEmail: user?.email,
      riskAssessment: assessment
        ? {
            riskScore: assessment.riskScore,
            riskCategory: assessment.riskCategory,
            predictedIncidents: assessment.predictedIncidents,
            confidenceScore: assessment.confidenceScore,
            breakdown: {
              geopolitical: assessment.geopoliticalRisk,
              weather: assessment.weatherRisk,
              route: assessment.routeRisk
            },
            forecastData: assessment.forecastData
          }
        : null,
      premiumCalculation: premium
        ? {
            basePremium: premium.basePremium,
            riskMultiplier: premium.riskMultiplier,
            totalPremium: premium.totalPremium,
            deductibles: premium.deductibles,
            coverageOptions: premium.coverageOptions
          }
        : null
    };
  }
}
