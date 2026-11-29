import { describe, expect, it } from 'vitest';
import {
  calculateEnvironmentalImpact,
  DEFAULT_IMPACT_INPUT,
  EMISSION_FACTORS,
} from '../src/shared/impactCalculator.ts';
import { ImpactSimulationInputSchema } from '../src/shared/schemas.ts';

describe('Environmental Impact Simulator Formulas', () => {
  it('computes accurate weekly, monthly, and annualized CO2e savings for default scenario', () => {
    const res = calculateEnvironmentalImpact(DEFAULT_IMPACT_INPUT);

    // Transit: 40 * (0.192 - 0.068) = 4.96
    expect(res.breakdown.find((b) => b.id === 'transit')?.weeklyCo2Kg).toBe(4.96);
    // Carpool: 30 * 0.192 * (1 - 1/3) = 3.84
    expect(res.breakdown.find((b) => b.id === 'carpool')?.weeklyCo2Kg).toBe(3.84);
    // Walk/cycle: 15 * 0.192 = 2.88
    expect(res.breakdown.find((b) => b.id === 'active_transport')?.weeklyCo2Kg).toBe(2.88);
    // Electricity: 18 * 0.417 = 7.506 -> 7.51
    expect(res.breakdown.find((b) => b.id === 'electricity')?.weeklyCo2Kg).toBe(7.51);
    // Heating: 25 * 0.184 = 4.6
    expect(res.breakdown.find((b) => b.id === 'heating')?.weeklyCo2Kg).toBe(4.6);
    // Consumption: 2 * 1.8 = 3.6
    expect(res.breakdown.find((b) => b.id === 'consumption')?.weeklyCo2Kg).toBe(3.6);

    // Total weekly = 27.386 -> 27.39
    expect(res.weekly.co2AvoidedKg).toBe(27.39);
    // Distance avoided: 40 + 20 + 15 = 75 km
    expect(res.weekly.distanceAvoidedKm).toBe(75);
    // Fuel saved: (75 / 100) * 8.2 = 6.15 L
    expect(res.weekly.fuelSavedLiters).toBe(6.15);
    // Monthly scales by 4.333
    expect(res.monthly.co2AvoidedKg).toBeCloseTo(
      27.386 * EMISSION_FACTORS.WEEKS_PER_MONTH,
      1
    );
  });

  it('safely clamps negative and NaN inputs to zero', () => {
    const res = calculateEnvironmentalImpact({
      carToTransitKmPerWeek: -50,
      carpoolKmPerWeek: Number.NaN,
      carpoolPassengers: 1,
      walkCycleKmPerWeek: -10,
      electricitySavedKwhPerWeek: -5,
      heatingSavedKwhPerWeek: 0,
      deliveriesAvoidedPerWeek: -3,
      fuelPricePerLiterUsd: -2,
      gridEmissionFactorKgPerKwh: -1,
    });

    expect(res.weekly.co2AvoidedKg).toBe(0);
    expect(res.weekly.distanceAvoidedKm).toBe(0);
    expect(res.weekly.fuelSavedLiters).toBe(0);
    expect(res.monthly.co2AvoidedKg).toBe(0);
  });

  it('rejects out-of-range or incorrect unit inputs in Zod schema', () => {
    const invalid = ImpactSimulationInputSchema.safeParse({
      ...DEFAULT_IMPACT_INPUT,
      carToTransitKmPerWeek: -15,
      carpoolPassengers: 1,
      gridEmissionFactorKgPerKwh: 5.5,
    });
    expect(invalid.success).toBe(false);
  });

  it('explicitly distinguishes CO2e savings from local PM2.5 reductions', () => {
    const res = calculateEnvironmentalImpact(DEFAULT_IMPACT_INPUT);
    expect(res.scientificDistinctionNote.toLowerCase()).toContain('not identical');
    expect(res.scientificDistinctionNote).toContain('PM2.5');
    expect(res.scientificDistinctionNote).toContain('CO2e');
  });
});
