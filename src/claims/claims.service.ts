import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { InsuranceRequestsService } from '../insurance-requests/insurance-requests.service';
import { RequestStatus } from '../insurance-requests/schemas/insurance-request.schema';
import { UserRole } from '../users/schemas/user.schema';
import { CreateClaimDto } from './dto/create-claim.dto';
import { Claim, ClaimDocument } from './schemas/claim.schema';

type AuthUser = { sub: string; role: UserRole };

@Injectable()
export class ClaimsService {
  constructor(
    @InjectModel(Claim.name) private readonly claimModel: Model<ClaimDocument>,
    private readonly insuranceRequestsService: InsuranceRequestsService
  ) {}

  async create(user: AuthUser, dto: CreateClaimDto) {
    const contract = await this.insuranceRequestsService.findOne(dto.contratId, user);

    if (contract.status === RequestStatus.REJECTED) {
      throw new BadRequestException('Claims cannot be created for rejected contracts');
    }

    const created = await this.claimModel.create({
      userId: new Types.ObjectId(user.sub),
      contratId: new Types.ObjectId(dto.contratId),
      typeSinistre: dto.typeSinistre,
      description: dto.description,
      dateSinistre: new Date(dto.dateSinistre),
      montantEstime: dto.montantEstime,
      photos: dto.photos ?? []
    });

    return this.toResponse(created);
  }

  async findAll(user: AuthUser, contractId?: string) {
    if (contractId) {
      await this.insuranceRequestsService.findOne(contractId, user);
    }

    const filter: Record<string, unknown> = {};
    if (user.role !== UserRole.ADMIN) {
      filter.userId = Types.ObjectId.isValid(user.sub) ? new Types.ObjectId(user.sub) : user.sub;
    }
    if (contractId) {
      filter.contratId = Types.ObjectId.isValid(contractId)
        ? new Types.ObjectId(contractId)
        : contractId;
    }

    const claims = await this.claimModel.find(filter).sort({ createdAt: -1 }).exec();
    return claims.map((claim) => this.toResponse(claim));
  }

  async findOne(id: string, user: AuthUser) {
    const claim = await this.claimModel.findById(id).exec();
    if (!claim) {
      throw new NotFoundException('Claim not found');
    }

    this.ensureOwnershipOrAdmin(claim, user);
    return this.toResponse(claim);
  }

  private ensureOwnershipOrAdmin(claim: ClaimDocument, user: AuthUser): void {
    if (user.role === UserRole.ADMIN) {
      return;
    }

    if (claim.userId.toString() !== user.sub) {
      throw new ForbiddenException('You do not have access to this claim');
    }
  }

  private toResponse(claim: ClaimDocument) {
    const id = claim.id?.toString() ?? (claim._id as unknown as { toString: () => string }).toString();
    const contractId =
      claim.contratId && typeof claim.contratId === 'object' && 'toString' in claim.contratId
        ? claim.contratId.toString()
        : String(claim.contratId ?? '');
    return {
      id,
      _id: id,
      contratId: contractId,
      typeSinistre: claim.typeSinistre,
      description: claim.description,
      dateSinistre: claim.dateSinistre.toISOString(),
      montantEstime: claim.montantEstime,
      photos: claim.photos ?? [],
      status: claim.status,
      createdAt: (claim.createdAt ?? new Date()).toISOString(),
      montantRembourse: claim.montantRembourse ?? null,
      commentaire: claim.commentaire ?? null
    };
  }
}
