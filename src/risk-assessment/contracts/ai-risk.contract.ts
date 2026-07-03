import { RiskCategory } from '../schemas/risk-assessment.schema';

export interface AiRiskPredictRequest {
  cargo_value: number;
  cargo_type?: string;
  product_category?: string;
  weight_mt?: number;
  fuel_price_index?: number;
  carrier_reliability_score?: number;
  transport_type: 'maritime' | 'air' | 'road' | 'rail';
  origin: string;
  destination: string;
  origin_lat: number;
  origin_lon: number;
  destination_lat: number;
  destination_lon: number;
  departure_date: string;
  arrival_date: string;
  hazardous_materials: boolean;
  temperature_controlled: boolean;
  include_geopolitical: boolean;
  include_weather: boolean;
}

export interface AiRiskPredictResponse {
  risk_score: number;
  risk_category: string;
  predicted_incidents?: number;
  confidence_score?: number;
  risk_breakdown?: {
    geopolitical?: number;
    weather?: number;
    route?: number;
    historical?: number;
  };
  forecast_volatility?: number[];
  monte_carlo?: Record<string, any>;
  premium?: Record<string, any>;
  timestamp?: string;
}

export interface AiForecastRequest {
  region?: string;
  route_pattern?: {
    origin: string;
    destination: string;
  };
  origin_lat?: number;
  origin_lon?: number;
  destination_lat?: number;
  destination_lon?: number;
  horizon_days: number;
  forecast_type: 'regional' | 'route' | 'global';
  include_weather?: boolean;
  include_geopolitical?: boolean;
}

export interface NormalizedRiskAssessment {
  riskScore: number;
  riskCategory: RiskCategory;
  predictedIncidents?: number;
  confidenceScore?: number;
  geopoliticalRisk?: number;
  weatherRisk?: number;
  routeRisk?: number;
  forecastData?: Record<string, any>;
}
