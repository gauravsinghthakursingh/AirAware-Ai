import type {
  FormulaTrace,
  ImpactSimulationInput,
  ImpactSimulationResult,
} from './types.ts';

/**
 * Transparent, documented emission factors (EPA / DEFRA / IEA baseline averages).
 * Every constant is surfaced in the UI and API responses for full scientific auditability.
 */
export const EMISSION_FACTORS = {
  /** Average gasoline passenger vehicle tailpipe emissions (kg CO2e per km). Source: DEFRA/EPA avg ~192 g/km */
  PASSENGER_CAR_KG_CO2_PER_KM: 0.192,
  /** Average urban public bus/commuter rail emissions (kg CO2e per passenger-km). Source: DEFRA avg ~68 g/pkm */
  PUBLIC_TRANSIT_KG_CO2_PER_KM: 0.068,
  /** Average passenger car fuel consumption (Liters per 100 km). */
  CAR_FUEL_LITERS_PER_100KM: 8.2,
  /** Average residential natural gas / thermal heating emission factor (kg CO2e per kWh thermal). */
  HEATING_THERMAL_KG_CO2_PER_KWH: 0.184,
  /** Conservative lifecycle transport & packaging estimate per avoided discretionary parcel/consumption item (kg CO2e). */
  DELIVERY_CONSUMPTION_KG_CO2_PER_ITEM: 1.8,
  /** Weeks per average Gregorian month (365 / 12 / 7). */
  WEEKS_PER_MONTH: 4.333,
  /** Weeks per year. */
  WEEKS_PER_YEAR: 52,
} as const;

export const DEFAULT_IMPACT_INPUT: ImpactSimulationInput = {
  carToTransitKmPerWeek: 40,
  carpoolKmPerWeek: 30,
  carpoolPassengers: 3,
  walkCycleKmPerWeek: 15,
  electricitySavedKwhPerWeek: 18,
  heatingSavedKwhPerWeek: 25,
  deliveriesAvoidedPerWeek: 2,
  fuelPricePerLiterUsd: 1.15,
  gridEmissionFactorKgPerKwh: 0.417,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampNonNegative(n: number, max: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, max);
}

export function calculateEnvironmentalImpact(
  rawInput: ImpactSimulationInput
): ImpactSimulationResult {
  const carToTransitKm = clampNonNegative(rawInput.carToTransitKmPerWeek, 5000);
  const carpoolKm = clampNonNegative(rawInput.carpoolKmPerWeek, 5000);
  const carpoolPassengers = Math.max(2, Math.min(8, Math.round(rawInput.carpoolPassengers || 2)));
  const walkCycleKm = clampNonNegative(rawInput.walkCycleKmPerWeek, 1000);
  const electricityKwh = clampNonNegative(rawInput.electricitySavedKwhPerWeek, 2000);
  const heatingKwh = clampNonNegative(rawInput.heatingSavedKwhPerWeek, 3000);
  const deliveries = clampNonNegative(rawInput.deliveriesAvoidedPerWeek, 100);
  const fuelPrice = clampNonNegative(rawInput.fuelPricePerLiterUsd, 10);
  const gridFactor = clampNonNegative(rawInput.gridEmissionFactorKgPerKwh, 1.5);

  // 1. Replacing solo car trips with public transport
  const transitNetFactor =
    EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM -
    EMISSION_FACTORS.PUBLIC_TRANSIT_KG_CO2_PER_KM; // 0.124 kg CO2e/km
  const transitCo2Weekly = carToTransitKm * transitNetFactor;

  // 2. Carpooling: splitting vehicle emissions across N occupants saves (1 - 1/N) of solo car emissions per km
  const carpoolReductionRatio = 1 - 1 / carpoolPassengers;
  const carpoolCo2Weekly =
    carpoolKm * EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM * carpoolReductionRatio;
  const carpoolEffectiveKmAvoided = carpoolKm * carpoolReductionRatio;

  // 3. Walking or cycling short journeys (zero direct tailpipe emissions)
  const walkCycleCo2Weekly = walkCycleKm * EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM;

  // 4. Household electricity efficiency
  const electricityCo2Weekly = electricityKwh * gridFactor;

  // 5. Household heating efficiency
  const heatingCo2Weekly = heatingKwh * EMISSION_FACTORS.HEATING_THERMAL_KG_CO2_PER_KWH;

  // 6. Reduced unnecessary consumption / deliveries
  const consumptionCo2Weekly =
    deliveries * EMISSION_FACTORS.DELIVERY_CONSUMPTION_KG_CO2_PER_ITEM;

  const weeklyCo2AvoidedKg =
    transitCo2Weekly +
    carpoolCo2Weekly +
    walkCycleCo2Weekly +
    electricityCo2Weekly +
    heatingCo2Weekly +
    consumptionCo2Weekly;

  const weeklyDistanceAvoidedKm =
    carToTransitKm + carpoolEffectiveKmAvoided + walkCycleKm;

  const weeklyFuelSavedLiters =
    (weeklyDistanceAvoidedKm / 100) * EMISSION_FACTORS.CAR_FUEL_LITERS_PER_100KM;
  const weeklyFuelCostSavedUsd = weeklyFuelSavedLiters * fuelPrice;

  const m = EMISSION_FACTORS.WEEKS_PER_MONTH;

  const breakdown: FormulaTrace[] = [
    {
      id: 'transit',
      label: 'Car to Public Transit',
      formula: `${carToTransitKm} km × (${EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM} − ${EMISSION_FACTORS.PUBLIC_TRANSIT_KG_CO2_PER_KM}) kg CO2e/km`,
      weeklyCo2Kg: round2(transitCo2Weekly),
      monthlyCo2Kg: round2(transitCo2Weekly * m),
      emissionFactor: `${round2(transitNetFactor)} kg CO2e/km net avoided`,
      assumption: 'Compares average gasoline car (0.192 kg/km) against urban bus/rail average (0.068 kg/passenger-km).',
    },
    {
      id: 'carpool',
      label: `Carpooling (${carpoolPassengers} riders)`,
      formula: `${carpoolKm} km × ${EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM} kg/km × (1 − 1/${carpoolPassengers})`,
      weeklyCo2Kg: round2(carpoolCo2Weekly),
      monthlyCo2Kg: round2(carpoolCo2Weekly * m),
      emissionFactor: `${round2(EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM * carpoolReductionRatio)} kg CO2e/km net`,
      assumption: `Assumes ${carpoolPassengers} occupants share one passenger car instead of driving solo vehicles.`,
    },
    {
      id: 'active_transport',
      label: 'Walking & Cycling Short Trips',
      formula: `${walkCycleKm} km × ${EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM} kg CO2e/km`,
      weeklyCo2Kg: round2(walkCycleCo2Weekly),
      monthlyCo2Kg: round2(walkCycleCo2Weekly * m),
      emissionFactor: `${EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM} kg CO2e/km`,
      assumption: 'Replaces short cold-start car trips with zero-tailpipe active transport when outdoor AQI permits.',
    },
    {
      id: 'electricity',
      label: 'Household Electricity Efficiency',
      formula: `${electricityKwh} kWh × ${gridFactor} kg CO2e/kWh`,
      weeklyCo2Kg: round2(electricityCo2Weekly),
      monthlyCo2Kg: round2(electricityCo2Weekly * m),
      emissionFactor: `${gridFactor} kg CO2e/kWh regional grid factor`,
      assumption: 'Uses configurable regional electricity grid carbon intensity (default US/global avg 0.417 kg CO2e/kWh).',
    },
    {
      id: 'heating',
      label: 'Heating Energy Reduction',
      formula: `${heatingKwh} kWh_th × ${EMISSION_FACTORS.HEATING_THERMAL_KG_CO2_PER_KWH} kg CO2e/kWh_th`,
      weeklyCo2Kg: round2(heatingCo2Weekly),
      monthlyCo2Kg: round2(heatingCo2Weekly * m),
      emissionFactor: `${EMISSION_FACTORS.HEATING_THERMAL_KG_CO2_PER_KWH} kg CO2e/kWh thermal`,
      assumption: 'Based on residential natural gas thermal combustion factor; draft sealing and thermostat optimization.',
    },
    {
      id: 'consumption',
      label: 'Reduced Unnecessary Consumption',
      formula: `${deliveries} items × ${EMISSION_FACTORS.DELIVERY_CONSUMPTION_KG_CO2_PER_ITEM} kg CO2e/item`,
      weeklyCo2Kg: round2(consumptionCo2Weekly),
      monthlyCo2Kg: round2(consumptionCo2Weekly * m),
      emissionFactor: `${EMISSION_FACTORS.DELIVERY_CONSUMPTION_KG_CO2_PER_ITEM} kg CO2e/avoided parcel`,
      assumption: 'Conservative estimate for avoided last-mile delivery packaging and transport energy.',
    },
  ];

  return {
    weekly: {
      co2AvoidedKg: round2(weeklyCo2AvoidedKg),
      distanceAvoidedKm: round2(weeklyDistanceAvoidedKm),
      fuelSavedLiters: round2(weeklyFuelSavedLiters),
      fuelCostSavedUsd: round2(weeklyFuelCostSavedUsd),
    },
    monthly: {
      co2AvoidedKg: round2(weeklyCo2AvoidedKg * m),
      distanceAvoidedKm: round2(weeklyDistanceAvoidedKm * m),
      fuelSavedLiters: round2(weeklyFuelSavedLiters * m),
      fuelCostSavedUsd: round2(weeklyFuelCostSavedUsd * m),
    },
    annualizedCo2AvoidedKg: round2(weeklyCo2AvoidedKg * EMISSION_FACTORS.WEEKS_PER_YEAR),
    breakdown,
    assumptions: [
      `Passenger vehicle baseline: ${EMISSION_FACTORS.PASSENGER_CAR_KG_CO2_PER_KM} kg CO2e/km and ${EMISSION_FACTORS.CAR_FUEL_LITERS_PER_100KM} L/100km fuel economy.`,
      `Monthly projections multiply weekly values by ${EMISSION_FACTORS.WEEKS_PER_MONTH} weeks/month (365 ÷ 12 ÷ 7).`,
      'Fuel cost savings reflect direct pump fuel avoided and exclude parking, maintenance, or transit fares.',
      'Actual household savings vary by vehicle powertrain (ICE vs hybrid vs EV), local grid fuel mix, and transit occupancy.',
    ],
    scientificDistinctionNote:
      'Scientific Distinction: Estimated CO2e savings measure greenhouse gas emissions avoided and are NOT identical to local PM2.5 particulate reductions. Local PM2.5 depends on vehicle emission standards, non-exhaust brake and tire wear, residential wood/coal burning, industrial sources, and winter atmospheric inversions.',
  };
}
