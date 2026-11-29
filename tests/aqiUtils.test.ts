import { describe, expect, it } from 'vitest';
import {
  calculateHepaSizing,
  computeDataAgeMinutes,
  computeVentilationWindow,
  getAqiSeverity,
  getFamilySafetyGuidance,
  isDataStale,
  pm25ToUsAqi,
} from '../src/shared/aqiUtils.ts';

describe('AQI Utilities, Stale Data, Missing Readings & Indoor Air Math', () => {
  it('handles missing / null / NaN AQI values without fabricating numbers', () => {
    const sevNull = getAqiSeverity(null, 'us_epa');
    const sevNaN = getAqiSeverity(Number.NaN, 'european_eaqi');

    expect(sevNull.code).toBe('N/A');
    expect(sevNull.label).toBe('Measurement Unavailable');
    expect(sevNaN.code).toBe('N/A');
    expect(pm25ToUsAqi(null)).toBeNull();
    expect(pm25ToUsAqi(-5)).toBeNull();
  });

  it('returns non-color-dependent severity codes across US EPA and EU EAQI standards', () => {
    expect(getAqiSeverity(35, 'us_epa').code).toBe('EPA-1');
    expect(getAqiSeverity(130, 'us_epa').code).toBe('EPA-3');
    expect(getAqiSeverity(265, 'us_epa').code).toBe('EPA-5');
    expect(getAqiSeverity(340, 'us_epa').code).toBe('EPA-6');

    expect(getAqiSeverity(18, 'european_eaqi').code).toBe('EAQI-1');
    expect(getAqiSeverity(92, 'european_eaqi').code).toBe('EAQI-5');
  });

  it('detects stale AQI timestamps older than 180 minutes', () => {
    const now = new Date('2026-11-29T12:00:00Z');
    const freshTs = '2026-11-29T11:15:00Z'; // 45 min old
    const staleTs = '2026-11-29T07:30:00Z'; // 270 min old

    expect(computeDataAgeMinutes(freshTs, now)).toBe(45);
    expect(isDataStale(freshTs, now)).toBe(false);
    expect(computeDataAgeMinutes(staleTs, now)).toBe(270);
    expect(isDataStale(staleTs, now)).toBe(true);
    expect(isDataStale('invalid-timestamp', now)).toBe(true);
  });

  it('computes optimal ventilation window and handles empty hourly arrays', () => {
    const empty = computeVentilationWindow([]);
    expect(empty.bestWindowLabel).toBe('Unavailable');
    expect(empty.bestWindowAvgPm25).toBeNull();

    const severeHourly = Array.from({ length: 12 }, (_, i) => ({
      time: `2026-11-29T${String(i).padStart(2, '0')}:00`,
      usAqi: 185,
      europeanAqi: 110,
      pm2_5: 95 + i,
      pm10: 140,
      no2: 45,
      o3: 30,
    }));
    const severeAdvice = computeVentilationWindow(severeHourly);
    expect(severeAdvice.status).toBe('avoid_ventilation');
    expect(severeAdvice.bestWindowAvgPm25).toBe(96);

    const cleanHourly = Array.from({ length: 6 }, (_, i) => ({
      time: `2026-11-29T${String(10 + i).padStart(2, '0')}:00`,
      usAqi: 38,
      europeanAqi: 22,
      pm2_5: 9.5,
      pm10: 18,
      no2: 12,
      o3: 40,
    }));
    expect(computeVentilationWindow(cleanHourly).status).toBe('favorable');
  });

  it('sizes HEPA CADR accurately for 4.8 ACH and 6.0 ACH severe smog mode', () => {
    const standard = calculateHepaSizing(5, 4, 2.5, false);
    expect(standard.roomVolumeM3).toBe(50);
    expect(standard.recommendedCadrM3h).toBe(240);

    const severe = calculateHepaSizing(5, 4, 2.5, true);
    expect(severe.recommendedCadrM3h).toBe(300);
  });

  it('includes non-medical disclaimer in all Family Safety Mode profiles', () => {
    for (const profile of [
      'general',
      'children',
      'older_adults',
      'respiratory_sensitive',
    ] as const) {
      const guidance = getFamilySafetyGuidance(profile, 180);
      expect(guidance.keyActions.length).toBeGreaterThanOrEqual(2);
      expect(guidance.disclaimer.toLowerCase()).toContain('not medical advice');
    }
  });
});
