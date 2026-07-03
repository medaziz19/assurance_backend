import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ClaimDocument = Claim & Document;

export enum ClaimStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected'
}

export enum ClaimVerificationVerdict {
  VERIFIED = 'verified',
  NEEDS_REVIEW = 'needs_review',
  SUSPICIOUS = 'suspicious'
}

export interface ClaimVerification {
  request: Record<string, unknown>;
  evidence: Record<string, unknown>;
  inconsistencies: string[];
  fraudScore: number;
  verdict: ClaimVerificationVerdict;
  provider: string;
  verifiedBy: string;
  verifiedAt: Date;
}

@Schema({ timestamps: true })
export class Claim {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InsuranceRequest', required: true })
  contratId: Types.ObjectId;

  @Prop({ required: true })
  typeSinistre: string;

  @Prop({ required: true })
  description: string;

  @Prop({ type: Date, required: true })
  dateSinistre: Date;

  @Prop({ type: Number, required: true })
  montantEstime: number;

  @Prop({ type: [String], default: [] })
  photos: string[];

  @Prop({ type: String, enum: ClaimStatus, default: ClaimStatus.PENDING })
  status: ClaimStatus;

  @Prop({ type: Number })
  montantRembourse?: number;

  @Prop()
  commentaire?: string;

  @Prop({ type: Object })
  verification?: ClaimVerification;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ClaimSchema = SchemaFactory.createForClass(Claim);
