import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { firstValueFrom } from 'rxjs';
import { InsuranceRequestsService } from '../insurance-requests/insurance-requests.service';
import { RequestStatus } from '../insurance-requests/schemas/insurance-request.schema';
import { UserRole } from '../users/schemas/user.schema';
import { CreateClaimDto } from './dto/create-claim.dto';
import { ClaimVerificationCheck, VerifyClaimDto } from './dto/verify-claim.dto';
import {
  Claim,
  ClaimDocument,
  ClaimVerificationVerdict
} from './schemas/claim.schema';

type AuthUser = { sub: string; role: UserRole };
type VerificationEvidence = {
  providerEnabled: boolean;
  provider: string;
  checks: Record<string, { ok: boolean; data?: unknown; error?: string }>;
  note?: string;
};

@Injectable()
export class ClaimsService {
  private readonly logger = new Logger(ClaimsService.name);
  private readonly defaultChecks: ClaimVerificationCheck[] = [
    ClaimVerificationCheck.VESSEL_PARTICULARS,
    ClaimVerificationCheck.POSITION_ROUTE,
    ClaimVerificationCheck.INSPECTION,
    ClaimVerificationCheck.WEATHER,
    ClaimVerificationCheck.OWNERSHIP
  ];

  constructor(
    @InjectModel(Claim.name) private readonly claimModel: Model<ClaimDocument>,
    private readonly insuranceRequestsService: InsuranceRequestsService,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService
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

  async verifyClaim(id: string, user: AuthUser, dto: VerifyClaimDto) {
    const claim = await this.claimModel.findById(id).exec();
    if (!claim) {
      throw new NotFoundException('Claim not found');
    }

    const requestedChecks = dto.requestedChecks?.length ? dto.requestedChecks : this.defaultChecks;
    const evidence = await this.collectVerificationEvidence(dto, requestedChecks);
    const inconsistencies = this.detectInconsistencies(claim, dto, evidence);
    const fraudScore = this.computeFraudScore(inconsistencies, evidence);
    const verdict = this.resolveVerdict(fraudScore);

    claim.verification = {
      request: {
        ...dto,
        requestedChecks
      },
      evidence,
      inconsistencies,
      fraudScore,
      verdict,
      provider: evidence.provider,
      verifiedBy: user.sub,
      verifiedAt: new Date()
    };

    await claim.save();
    this.logger.log(`Claim ${id} verified with verdict=${verdict} fraudScore=${fraudScore}`);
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

  private async collectVerificationEvidence(
    dto: VerifyClaimDto,
    requestedChecks: ClaimVerificationCheck[]
  ): Promise<VerificationEvidence> {
    const baseUrl = (this.configService.get<string>('DATADOCKED_BASE_URL') || '').trim();
    const apiKey = (this.configService.get<string>('DATADOCKED_API_KEY') || '').trim();

    if (!baseUrl || !apiKey) {
      return {
        providerEnabled: false,
        provider: 'manual-fallback',
        checks: {},
        note: 'DataDocked credentials missing in environment. Verification used manual fallback signals only.'
      };
    }

    const checks: VerificationEvidence['checks'] = {};
    await Promise.all(
      requestedChecks.map(async (check) => {
        try {
          checks[check] = {
            ok: true,
            data: await this.fetchDataDockedCheck(baseUrl, apiKey, check, dto)
          };
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown external verification error';
          checks[check] = {
            ok: false,
            error: message
          };
        }
      })
    );

    return {
      providerEnabled: true,
      provider: 'datadocked',
      checks
    };
  }

  private async fetchDataDockedCheck(
    baseUrl: string,
    apiKey: string,
    check: ClaimVerificationCheck,
    dto: VerifyClaimDto
  ): Promise<unknown> {
    const timeoutMs = this.configService.get<number>('DATADOCKED_TIMEOUT_MS', 12000);
    const imoOrMmsi = (dto.vesselImo || dto.vesselMmsi || '').trim();
    if (!imoOrMmsi) {
      throw new BadRequestException('DataDocked checks require vesselImo or vesselMmsi');
    }

    const vesselParams = {
      imo_or_mmsi: imoOrMmsi
    };

    const endpointMap: Record<ClaimVerificationCheck, { path: string; params: Record<string, unknown> }> = {
      [ClaimVerificationCheck.VESSEL_PARTICULARS]: {
        path: '/get-vessel-particulars',
        params: vesselParams
      },
      [ClaimVerificationCheck.POSITION_ROUTE]: {
        path: '/get-vessel-location',
        params: {
          ...vesselParams,
          incident_datetime: dto.incidentDateTime,
          incident_latitude: dto.incidentLatitude,
          incident_longitude: dto.incidentLongitude
        }
      },
      [ClaimVerificationCheck.INSPECTION]: {
        path: '/vessel-mou',
        params: {
          imo: dto.vesselImo || dto.vesselMmsi
        }
      },
      [ClaimVerificationCheck.WEATHER]: {
        path: '/get-vessel-weather',
        params: {
          ...vesselParams,
          incident_datetime: dto.incidentDateTime,
          incident_latitude: dto.incidentLatitude,
          incident_longitude: dto.incidentLongitude
        }
      },
      [ClaimVerificationCheck.OWNERSHIP]: {
        path: '/get-vessel-management-data',
        params: vesselParams
      }
    };

    const entry = endpointMap[check];
    const url = `${baseUrl.replace(/\/$/, '')}${entry.path}`;

    try {
      const response = await firstValueFrom(
        this.httpService.get(url, {
          timeout: timeoutMs,
          params: entry.params,
          headers: {
            accept: 'application/json',
            'x-api-key': apiKey
          }
        })
      );
      return response.data;
    } catch (error: unknown) {
      const response = (error as { response?: { status?: number; data?: unknown } }).response;
      const status = response?.status;
      const body = response?.data;
      const detail =
        typeof body === 'string'
          ? body
          : body && typeof body === 'object' && 'message' in body
            ? String((body as { message?: unknown }).message)
            : body && typeof body === 'object' && 'detail' in body
              ? String((body as { detail?: unknown }).detail)
              : 'Unknown provider error';

      throw new BadGatewayException(`DataDocked ${check} check failed${status ? ` (${status})` : ''}: ${detail}`);
    }
  }

  private detectInconsistencies(
    claim: ClaimDocument,
    dto: VerifyClaimDto,
    evidence: VerificationEvidence
  ): string[] {
    const inconsistencies: string[] = [];

    if (!dto.vesselImo && !dto.vesselMmsi && !dto.vesselName && !dto.vesselHint) {
      inconsistencies.push('Missing vessel identifiers (IMO, MMSI, name, or vessel hint).');
    }

    const claimDate = claim.dateSinistre ? new Date(claim.dateSinistre) : null;
    const incidentDate = new Date(dto.incidentDateTime);
    if (claimDate && Number.isFinite(incidentDate.getTime())) {
      const deltaDays = Math.abs(claimDate.getTime() - incidentDate.getTime()) / (1000 * 60 * 60 * 24);
      if (deltaDays > 3) {
        inconsistencies.push('Incident timestamp differs from stored claim date by more than 3 days.');
      }
    }

    if (!evidence.providerEnabled) {
      inconsistencies.push('External provider not configured; verification evidence is incomplete.');
    }

    const failedChecks = Object.entries(evidence.checks)
      .filter(([, value]) => !value.ok)
      .map(([check]) => check);
    failedChecks.forEach((check) => {
      inconsistencies.push(`External check failed: ${check}.`);
    });

    const positionData = evidence.checks[ClaimVerificationCheck.POSITION_ROUTE]?.data;
    const positionMatchScore = this.extractNumericValue(positionData, [
      'match_score',
      'location_match_score',
      'position_match_score'
    ]);
    if (positionMatchScore !== null && positionMatchScore < 0.5) {
      inconsistencies.push('AIS route match is low for the reported incident location.');
    }

    const aisGapHours = this.extractNumericValue(positionData, ['ais_gap_hours']);
    if (aisGapHours !== null && aisGapHours > 6) {
      inconsistencies.push('AIS transmission gap greater than 6 hours around incident period.');
    }

    const inspectionData = evidence.checks[ClaimVerificationCheck.INSPECTION]?.data;
    const deficiencies = this.extractNumericValue(inspectionData, ['deficiency_count', 'deficiencies']);
    if (deficiencies !== null && deficiencies >= 10) {
      inconsistencies.push('Inspection history shows a high deficiency count.');
    }

    const weatherData = evidence.checks[ClaimVerificationCheck.WEATHER]?.data;
    const observedCondition = this.extractStringValue(weatherData, [
      'condition',
      'weather_condition',
      'summary'
    ]);
    if (
      dto.claimedWeatherCondition &&
      observedCondition &&
      dto.claimedWeatherCondition.trim().toLowerCase() !== observedCondition.trim().toLowerCase()
    ) {
      inconsistencies.push('Claimed weather condition does not match historical weather response.');
    }

    return Array.from(new Set(inconsistencies));
  }

  private computeFraudScore(inconsistencies: string[], evidence: VerificationEvidence): number {
    let score = 0.12;
    score += inconsistencies.length * 0.11;

    if (!evidence.providerEnabled) {
      score += 0.18;
    }

    const failedChecks = Object.values(evidence.checks).filter((check) => !check.ok).length;
    score += failedChecks * 0.08;

    return Number(Math.min(0.99, score).toFixed(4));
  }

  private resolveVerdict(fraudScore: number): ClaimVerificationVerdict {
    if (fraudScore >= 0.65) {
      return ClaimVerificationVerdict.SUSPICIOUS;
    }

    if (fraudScore >= 0.35) {
      return ClaimVerificationVerdict.NEEDS_REVIEW;
    }

    return ClaimVerificationVerdict.VERIFIED;
  }

  private extractNumericValue(payload: unknown, candidateKeys: string[]): number | null {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const source = payload as Record<string, unknown>;
    for (const key of candidateKeys) {
      const value = source[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }
      if (typeof value === 'string') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }

    return null;
  }

  private extractStringValue(payload: unknown, candidateKeys: string[]): string | null {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const source = payload as Record<string, unknown>;
    for (const key of candidateKeys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim()) {
        return value;
      }
    }

    return null;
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
      commentaire: claim.commentaire ?? null,
      verification: claim.verification
        ? {
            ...claim.verification,
            verifiedAt:
              claim.verification.verifiedAt instanceof Date
                ? claim.verification.verifiedAt.toISOString()
                : claim.verification.verifiedAt
          }
        : null
    };
  }
}
