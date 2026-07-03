import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type InsuranceRequestDocument = InsuranceRequest & Document;

export enum TransportType {
  MARITIME = 'maritime',
  AERIENNE = 'aerienne',
  TERRESTRE = 'terrestre'
}

export enum RequestStatus {
  PENDING = 'pending',
  ASSESSED = 'assessed',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ACTIVE = 'active'
}

@Schema({ timestamps: true })
export class InsuranceRequest {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  cargoType: string;

  @Prop({ required: true, type: Number })
  cargoValue: number;

  @Prop({ type: String })
  productCategory?: string;

  @Prop({ type: Number })
  weightMt?: number;

  @Prop({ required: true })
  origin: string;

  @Prop({ required: true })
  destination: string;

  @Prop({ type: Number })
  originLat?: number;

  @Prop({ type: Number })
  originLon?: number;

  @Prop({ type: Number })
  destinationLat?: number;

  @Prop({ type: Number })
  destinationLon?: number;

  @Prop({ type: String, enum: TransportType, required: true })
  transportType: TransportType;

  @Prop({ required: true, type: Date })
  departureDate: Date;

  @Prop({ required: true, type: Date })
  arrivalDate: Date;

  @Prop({ default: false })
  hazardousMaterials: boolean;

  @Prop({ default: false })
  temperatureControlled: boolean;

  @Prop({ type: Number })
  carrierReliabilityScore?: number;

  @Prop({ type: String, enum: RequestStatus, default: RequestStatus.PENDING })
  status: RequestStatus;
}

export const InsuranceRequestSchema = SchemaFactory.createForClass(InsuranceRequest);
