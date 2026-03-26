import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type PremiumCalculationDocument = PremiumCalculation & Document;

@Schema({ timestamps: true })
export class PremiumCalculation {
  @Prop({ type: Types.ObjectId, ref: 'InsuranceRequest', required: true, unique: true })
  insuranceRequestId: Types.ObjectId;

  @Prop({ type: Number, required: true })
  basePremium: number;

  @Prop({ type: Number, required: true })
  riskMultiplier: number;

  @Prop({ type: Number, required: true })
  totalPremium: number;

  @Prop({ type: Object })
  deductibles: Record<string, any>;

  @Prop({ type: Object })
  coverageOptions: Record<string, any>;
}

export const PremiumCalculationSchema = SchemaFactory.createForClass(PremiumCalculation);
