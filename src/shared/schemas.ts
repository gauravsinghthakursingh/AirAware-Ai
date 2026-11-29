import { z } from 'zod';

export const FamilyProfileSchema = z.enum([
  'general',
  'children',
  'older_adults',
  'respiratory_sensitive',
]);

export const LocationQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, 'Location search must be at least 2 characters')
    .max(80, 'Location search is too long')
    .regex(/^[\p{L}\p{N}\s,.'-]+$/u, 'Location contains unsupported characters'),
});

export const CoordinatesQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120).optional(),
  country: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(64).optional(),
});

export const AirContextSummarySchema = z.object({
  locationName: z.string().trim().min(1).max(120),
  measuredAt: z.string().max(64).optional(),
  isStale: z.boolean().optional(),
  isSimulatedFallback: z.boolean().optional(),
  usAqi: z.number().min(0).max(1000).nullable().optional(),
  europeanAqi: z.number().min(0).max(1000).nullable().optional(),
  pm2_5: z.number().min(0).max(5000).nullable().optional(),
  pm10: z.number().min(0).max(5000).nullable().optional(),
  no2: z.number().min(0).max(5000).nullable().optional(),
  so2: z.number().min(0).max(5000).nullable().optional(),
  o3: z.number().min(0).max(5000).nullable().optional(),
  co: z.number().min(0).max(100000).nullable().optional(),
  temperatureC: z.number().min(-90).max(70).nullable().optional(),
  windSpeedKmh: z.number().min(0).max(400).nullable().optional(),
  relativeHumidityPct: z.number().min(0).max(100).nullable().optional(),
  inversionRisk: z.enum(['low', 'moderate', 'high', 'unknown']).optional(),
  sources: z.array(z.string().max(120)).max(6).optional(),
});

export const AssistantRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Please enter a question of at least 3 characters.')
    .max(600, 'Question must be under 600 characters.'),
  profile: FamilyProfileSchema.default('general'),
  airContext: AirContextSummarySchema,
});

export const RoutineRequestSchema = z.object({
  profile: FamilyProfileSchema.default('general'),
  commuteMode: z
    .enum(['car', 'public_transit', 'walk_cycle', 'mixed', 'remote'])
    .default('mixed'),
  airContext: AirContextSummarySchema,
  hourlySummary: z
    .array(
      z.object({
        time: z.string().max(32),
        usAqi: z.number().nullable(),
        pm2_5: z.number().nullable(),
      })
    )
    .max(48)
    .default([]),
});

export const GeminiRecommendationItemSchema = z.object({
  title: z.string().min(2).max(160),
  action: z.string().min(4).max(500),
  whyItMatters: z.string().min(4).max(500),
  expectedImpact: z.string().min(4).max(400),
  priority: z.enum(['high', 'medium', 'low']),
  category: z.enum([
    'health_protection',
    'indoor_air',
    'commute',
    'household',
    'community',
  ]),
});

export const GeminiAssistantOutputSchema = z.object({
  summary: z.string().min(10).max(900),
  riskContext: z.string().min(5).max(600),
  recommendations: z.array(GeminiRecommendationItemSchema).min(1).max(6),
  indoorGuidance: z.array(z.string().min(3).max(300)).min(1).max(5),
  assumptions: z.array(z.string().min(3).max(300)).min(1).max(5),
  uncertainties: z.array(z.string().min(3).max(300)).min(1).max(5),
  disclaimer: z.string().min(10).max(400),
  dataAttribution: z.string().min(5).max(300),
});

export const RoutineBlockSchema = z.object({
  period: z.enum([
    'morning',
    'afternoon',
    'evening',
    'commute',
    'household',
    'outdoor_adjustments',
  ]),
  title: z.string().min(2).max(140),
  timeWindow: z.string().min(2).max(80),
  priority: z.enum(['high', 'medium', 'low']),
  steps: z.array(z.string().min(3).max(300)).min(1).max(5),
  expectedBenefit: z.string().min(4).max(350),
  whyItMatters: z.string().min(4).max(350),
});

export const GeminiRoutineOutputSchema = z.object({
  overview: z.string().min(10).max(800),
  blocks: z.array(RoutineBlockSchema).min(3).max(6),
  assumptions: z.array(z.string().min(3).max(300)).min(1).max(5),
  uncertainties: z.array(z.string().min(3).max(300)).min(1).max(5),
  disclaimer: z.string().min(10).max(400),
});

export const ImpactSimulationInputSchema = z.object({
  carToTransitKmPerWeek: z.coerce.number().min(0).max(5000),
  carpoolKmPerWeek: z.coerce.number().min(0).max(5000),
  carpoolPassengers: z.coerce.number().int().min(2).max(8),
  walkCycleKmPerWeek: z.coerce.number().min(0).max(1000),
  electricitySavedKwhPerWeek: z.coerce.number().min(0).max(2000),
  heatingSavedKwhPerWeek: z.coerce.number().min(0).max(3000),
  deliveriesAvoidedPerWeek: z.coerce.number().int().min(0).max(100),
  fuelPricePerLiterUsd: z.coerce.number().min(0).max(10),
  gridEmissionFactorKgPerKwh: z.coerce.number().min(0.01).max(1.5),
});

export const CreateActionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.enum(['commute', 'indoor_air', 'energy', 'community']),
  estimatedCo2Kg: z.coerce.number().min(0).max(250).default(0),
  notes: z.string().trim().max(300).optional(),
});

export const ToggleActionSchema = z.object({
  completed: z.boolean(),
});

export const ChallengeJoinSchema = z.object({
  joined: z.boolean(),
  progressDays: z.coerce.number().int().min(0).max(60).optional(),
});
