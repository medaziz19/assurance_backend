import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RiskAssessmentDocument = RiskAssessment & Document;

export enum RiskCategory {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

@Schema({ timestamps: true })
export class RiskAssessment {
  @Prop({ type: Types.ObjectId, ref: 'InsuranceRequest', required: true, unique: true })
  insuranceRequestId: Types.ObjectId;

  @Prop({ required: true, type: Number, min: 0, max: 1 })
  riskScore: number;

  @Prop({ type: String, enum: RiskCategory, required: true })
  riskCategory: RiskCategory;

  @Prop({ type: Number })
  predictedIncidents?: number;

  @Prop({ type: Number, min: 0, max: 1 })
  confidenceScore?: number;

  @Prop({ type: Number })
  geopoliticalRisk?: number;

  @Prop({ type: Number })
  weatherRisk?: number;

  @Prop({ type: Number })
  routeRisk?: number;

  @Prop({ type: Object })
  forecastData?: Record<string, any>;
}

export const RiskAssessmentSchema = SchemaFactory.createForClass(RiskAssessment);
