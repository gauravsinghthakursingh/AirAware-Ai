export type AqiStandard = 'us_epa' | 'european_eaqi';

export type FamilyProfile =
  | 'general'
  | 'children'
  | 'older_adults'
  | 'respiratory_sensitive';

export type UnitSystem = 'metric' | 'imperial';

export type ThemeMode = 'light' | 'dark' | 'system';

export type NavigationTab =
  | 'dashboard'
  | 'assistant'
  | 'indoor'
  | 'planner'
  | 'simulator'
  | 'map'
  | 'reports'
  | 'settings';

export interface GeoLocation {
  id: string;
  name: string;
  admin1?: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
  population?: number;
}

export interface PollutantReading {
  key: 'pm2_5' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co';
  label: string;
  chemicalFormula: string;
  value: number | null;
  unit: string;
  whoGuideline24h?: number;
  whoGuidelineNote: string;
  status: 'low' | 'moderate' | 'elevated' | 'high' | 'unavailable';
}

export interface WeatherContext {
  temperatureC: number | null;
  relativeHumidityPct: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  surfacePressureHpa: number | null;
  inversionRisk: 'low' | 'moderate' | 'high' | 'unknown';
  inversionExplanation: string;
}

export interface HourlyAirPoint {
  time: string;
  usAqi: number | null;
  europeanAqi: number | null;
  pm2_5: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
}

export interface DailyAirForecast {
  date: string;
  maxUsAqi: number | null;
  minUsAqi: number | null;
  avgPm2_5: number | null;
  maxPm2_5: number | null;
  avgPm10: number | null;
  dominantPollutant: string;
}

export interface AirQualityPayload {
  location: GeoLocation;
  measuredAt: string;
  fetchedAt: string;
  dataAgeMinutes: number;
  isStale: boolean;
  isSimulatedFallback: boolean;
  fallbackReason?: string;
  sources: {
    name: string;
    url: string;
    type: 'reanalysis_forecast' | 'ground_sensor' | 'simulated_fallback';
    coverage: string;
  }[];
  current: {
    usAqi: number | null;
    europeanAqi: number | null;
    dominantPollutant: string;
    pollutants: PollutantReading[];
    weather: WeatherContext;
  };
  hourly: HourlyAirPoint[];
  daily: DailyAirForecast[];
}

export interface MonitoringStation {
  id: string;
  name: string;
  provider: string;
  source: 'OpenAQ' | 'Open-Meteo Regional Grid' | 'Simulated Fallback';
  latitude: number;
  longitude: number;
  distanceKm: number;
  measuredAt: string | null;
  isStale: boolean;
  isHotspot: boolean;
  hotspotReason?: string;
  usAqiEstimate: number | null;
  parameters: {
    parameter: string;
    value: number | null;
    unit: string;
  }[];
  coverageSummary: string;
}

export interface CommunityMapPayload {
  center: {
    latitude: number;
    longitude: number;
    name: string;
  };
  fetchedAt: string;
  isSimulatedFallback: boolean;
  openAqConfigured: boolean;
  stationCount: number;
  hotspotCount: number;
  coverageNote: string;
  stations: MonitoringStation[];
}

export interface AiRecommendationItem {
  title: string;
  action: string;
  whyItMatters: string;
  expectedImpact: string;
  priority: 'high' | 'medium' | 'low';
  category: 'health_protection' | 'indoor_air' | 'commute' | 'household' | 'community';
}

export interface GeminiAssistantResponse {
  summary: string;
  riskContext: string;
  recommendations: AiRecommendationItem[];
  indoorGuidance: string[];
  assumptions: string[];
  uncertainties: string[];
  disclaimer: string;
  dataAttribution: string;
  model: string;
  generatedAt: string;
  cached: boolean;
}

export interface RoutineBlock {
  period: 'morning' | 'afternoon' | 'evening' | 'commute' | 'household' | 'outdoor_adjustments';
  title: string;
  timeWindow: string;
  priority: 'high' | 'medium' | 'low';
  steps: string[];
  expectedBenefit: string;
  whyItMatters: string;
}

export interface DailyRoutinePlan {
  locationName: string;
  profile: FamilyProfile;
  overview: string;
  blocks: RoutineBlock[];
  assumptions: string[];
  uncertainties: string[];
  disclaimer: string;
  model: string;
  generatedAt: string;
  cached: boolean;
}

export interface ImpactSimulationInput {
  carToTransitKmPerWeek: number;
  carpoolKmPerWeek: number;
  carpoolPassengers: number;
  walkCycleKmPerWeek: number;
  electricitySavedKwhPerWeek: number;
  heatingSavedKwhPerWeek: number;
  deliveriesAvoidedPerWeek: number;
  fuelPricePerLiterUsd: number;
  gridEmissionFactorKgPerKwh: number;
}

export interface FormulaTrace {
  id: string;
  label: string;
  formula: string;
  weeklyCo2Kg: number;
  monthlyCo2Kg: number;
  emissionFactor: string;
  assumption: string;
}

export interface ImpactSimulationResult {
  weekly: {
    co2AvoidedKg: number;
    distanceAvoidedKm: number;
    fuelSavedLiters: number;
    fuelCostSavedUsd: number;
  };
  monthly: {
    co2AvoidedKg: number;
    distanceAvoidedKm: number;
    fuelSavedLiters: number;
    fuelCostSavedUsd: number;
  };
  annualizedCo2AvoidedKg: number;
  breakdown: FormulaTrace[];
  assumptions: string[];
  scientificDistinctionNote: string;
}

export interface DailyActionLog {
  id: string;
  title: string;
  category: 'commute' | 'indoor_air' | 'energy' | 'community';
  completed: boolean;
  estimatedCo2Kg: number;
  loggedDate: string;
  notes?: string;
}

export interface CommunityChallenge {
  id: string;
  title: string;
  description: string;
  targetAction: string;
  durationDays: number;
  joined: boolean;
  progressDays: number;
  estimatedCo2KgPerParticipant: number;
}

export interface ImpactReportSummary {
  storageMode: 'postgresql' | 'memory-local';
  weeklySustainabilityScore: number;
  scoreBreakdown: {
    metric: string;
    weightPct: number;
    achievedPct: number;
    points: number;
    explanation: string;
  }[];
  totalCompletedActions: number;
  totalEstimatedCo2SavedKg: number;
  monthlySeries: {
    weekLabel: string;
    co2SavedKg: number;
    actionsCompleted: number;
  }[];
  actions: DailyActionLog[];
  challenges: CommunityChallenge[];
}

export interface AppSettings {
  familyProfile: FamilyProfile;
  aqiStandard: AqiStandard;
  unitSystem: UnitSystem;
  lowBandwidthMode: boolean;
  theme: ThemeMode;
  onboardingDismissed: boolean;
}
