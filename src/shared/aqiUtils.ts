import type { AqiStandard, FamilyProfile, HourlyAirPoint } from './types.ts';

export interface AqiSeverityMeta {
  level: number; // 1..6 or 0 for unavailable
  code: string; // Non-color-dependent accessible tier code
  label: string;
  shortLabel: string;
  rangeText: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  chartHex: string;
  advisory: string;
}

export const STALE_THRESHOLD_MINUTES = 180; // 3 hours

export function computeDataAgeMinutes(measuredAtIso: string, now: Date = new Date()): number {
  const parsed = Date.parse(measuredAtIso);
  if (Number.isNaN(parsed)) return STALE_THRESHOLD_MINUTES + 1;
  const diffMs = Math.max(0, now.getTime() - parsed);
  return Math.round(diffMs / 60000);
}

export function isDataStale(measuredAtIso: string, now: Date = new Date()): boolean {
  return computeDataAgeMinutes(measuredAtIso, now) > STALE_THRESHOLD_MINUTES;
}

export function getAqiSeverity(
  value: number | null | undefined,
  standard: AqiStandard = 'us_epa'
): AqiSeverityMeta {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return {
      level: 0,
      code: 'N/A',
      label: 'Measurement Unavailable',
      shortLabel: 'Unavailable',
      rangeText: 'No sensor reading',
      textClass: 'text-zinc-600 dark:text-zinc-400',
      surfaceClass: 'bg-zinc-100 dark:bg-zinc-800/60',
      borderClass: 'border-zinc-300 dark:border-zinc-700',
      chartHex: '#71717a',
      advisory: 'Current AQI data is unavailable from reporting stations. Check nearby monitoring sources before strenuous outdoor activity.',
    };
  }

  if (standard === 'european_eaqi') {
    if (value <= 20) {
      return {
        level: 1,
        code: 'EAQI-1',
        label: 'Good',
        shortLabel: 'Good',
        rangeText: '0–20 EAQI',
        textClass: 'text-emerald-700 dark:text-emerald-400',
        surfaceClass: 'bg-emerald-50 dark:bg-emerald-950/40',
        borderClass: 'border-emerald-200 dark:border-emerald-800/60',
        chartHex: '#059669',
        advisory: 'Air quality is clean under the European Air Quality Index. Suitable for normal outdoor routines and window ventilation.',
      };
    }
    if (value <= 40) {
      return {
        level: 2,
        code: 'EAQI-2',
        label: 'Fair',
        shortLabel: 'Fair',
        rangeText: '21–40 EAQI',
        textClass: 'text-teal-700 dark:text-teal-400',
        surfaceClass: 'bg-teal-50 dark:bg-teal-950/40',
        borderClass: 'border-teal-200 dark:border-teal-800/60',
        chartHex: '#0d9488',
        advisory: 'Air quality is fair. General households can maintain regular outdoor plans; highly sensitive individuals should monitor symptoms.',
      };
    }
    if (value <= 60) {
      return {
        level: 3,
        code: 'EAQI-3',
        label: 'Moderate',
        shortLabel: 'Moderate',
        rangeText: '41–60 EAQI',
        textClass: 'text-amber-800 dark:text-amber-400',
        surfaceClass: 'bg-amber-50 dark:bg-amber-950/40',
        borderClass: 'border-amber-200 dark:border-amber-800/60',
        chartHex: '#d97706',
        advisory: 'Sensitive groups may experience mild irritation during prolonged outdoor exertion. Prefer afternoon lower-smog windows.',
      };
    }
    if (value <= 80) {
      return {
        level: 4,
        code: 'EAQI-4',
        label: 'Poor',
        shortLabel: 'Poor',
        rangeText: '61–80 EAQI',
        textClass: 'text-orange-800 dark:text-orange-400',
        surfaceClass: 'bg-orange-50 dark:bg-orange-950/40',
        borderClass: 'border-orange-200 dark:border-orange-800/60',
        chartHex: '#ea580c',
        advisory: 'Reduce prolonged outdoor exercise. Run HEPA filtration indoors and limit window opening to brief low-pollution intervals.',
      };
    }
    if (value <= 100) {
      return {
        level: 5,
        code: 'EAQI-5',
        label: 'Very Poor',
        shortLabel: 'Very Poor',
        rangeText: '81–100 EAQI',
        textClass: 'text-rose-800 dark:text-rose-400',
        surfaceClass: 'bg-rose-50 dark:bg-rose-950/40',
        borderClass: 'border-rose-200 dark:border-rose-800/60',
        chartHex: '#dc2626',
        advisory: 'Avoid strenuous outdoor activity. Keep windows closed, use recirculating HEPA purification, and consider well-fitting N95/FFP2 masks outdoors.',
      };
    }
    return {
      level: 6,
      code: 'EAQI-6',
      label: 'Extremely Poor',
      shortLabel: 'Extreme',
      rangeText: '>100 EAQI',
      textClass: 'text-red-900 dark:text-red-300',
      surfaceClass: 'bg-red-100 dark:bg-red-950/60',
      borderClass: 'border-red-300 dark:border-red-800',
      chartHex: '#991b1b',
      advisory: 'Severe urban smog conditions. Stay indoors with mechanical air filtration running continuously and avoid unnecessary outdoor exposure.',
    };
  }

  // US EPA AQI Standard (0 - 500+)
  if (value <= 50) {
    return {
      level: 1,
      code: 'EPA-1',
      label: 'Good',
      shortLabel: 'Good',
      rangeText: '0–50 US AQI',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      surfaceClass: 'bg-emerald-50 dark:bg-emerald-950/40',
      borderClass: 'border-emerald-200 dark:border-emerald-800/60',
      chartHex: '#059669',
      advisory: 'Air quality is satisfactory with minimal pollution risk. Good conditions for walking, cycling, and natural cross-ventilation.',
    };
  }
  if (value <= 100) {
    return {
      level: 2,
      code: 'EPA-2',
      label: 'Moderate',
      shortLabel: 'Moderate',
      rangeText: '51–100 US AQI',
      textClass: 'text-teal-700 dark:text-teal-400',
      surfaceClass: 'bg-teal-50 dark:bg-teal-950/40',
      borderClass: 'border-teal-200 dark:border-teal-800/60',
      chartHex: '#0d9488',
      advisory: 'Acceptable air quality overall, though unusually sensitive individuals should consider moderating prolonged outdoor exertion.',
    };
  }
  if (value <= 150) {
    return {
      level: 3,
      code: 'EPA-3',
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive Alert',
      rangeText: '101–150 US AQI',
      textClass: 'text-amber-800 dark:text-amber-400',
      surfaceClass: 'bg-amber-50 dark:bg-amber-950/40',
      borderClass: 'border-amber-200 dark:border-amber-800/60',
      chartHex: '#d97706',
      advisory: 'Children, older adults, and respiratory-sensitive individuals should shorten outdoor exertion and prioritize indoor filtered air.',
    };
  }
  if (value <= 200) {
    return {
      level: 4,
      code: 'EPA-4',
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      rangeText: '151–200 US AQI',
      textClass: 'text-orange-800 dark:text-orange-400',
      surfaceClass: 'bg-orange-50 dark:bg-orange-950/40',
      borderClass: 'border-orange-200 dark:border-orange-800/60',
      chartHex: '#ea580c',
      advisory: 'Everyone may experience health impacts from elevated particulate matter. Move exercise indoors and operate HEPA purifiers.',
    };
  }
  if (value <= 300) {
    return {
      level: 5,
      code: 'EPA-5',
      label: 'Very Unhealthy',
      shortLabel: 'Very Unhealthy',
      rangeText: '201–300 US AQI',
      textClass: 'text-rose-800 dark:text-rose-400',
      surfaceClass: 'bg-rose-50 dark:bg-rose-950/40',
      borderClass: 'border-rose-200 dark:border-rose-800/60',
      chartHex: '#dc2626',
      advisory: 'High winter smog alert. Keep windows sealed, create a clean-air room with HEPA filtration, and wear well-fitted N95/KN95 masks if outdoors.',
    };
  }
  return {
    level: 6,
    code: 'EPA-6',
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    rangeText: '301+ US AQI',
    textClass: 'text-red-900 dark:text-red-300',
    surfaceClass: 'bg-red-100 dark:bg-red-950/60',
    borderClass: 'border-red-300 dark:border-red-800',
    chartHex: '#991b1b',
    advisory: 'Emergency-level particulate pollution. Avoid outdoor exertion completely, keep indoor air recirculated through HEPA filtration, and follow local advisories.',
  };
}

/**
 * Estimates US EPA AQI from PM2.5 (µg/m³) using official 2024 EPA breakpoints.
 */
export function pm25ToUsAqi(pm25: number | null | undefined): number | null {
  if (pm25 === null || pm25 === undefined || Number.isNaN(pm25) || pm25 < 0) {
    return null;
  }
  const c = Math.floor(pm25 * 10) / 10;
  const breakpoints = [
    { cLow: 0.0, cHigh: 9.0, iLow: 0, iHigh: 50 },
    { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
    { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
    { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
    { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
    { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 400 },
    { cLow: 325.5, cHigh: 500.4, iLow: 401, iHigh: 500 },
  ];
  for (const bp of breakpoints) {
    if (c <= bp.cHigh) {
      return Math.round(((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (c - bp.cLow) + bp.iLow);
    }
  }
  return 500;
}

export interface VentilationRecommendation {
  status: 'favorable' | 'caution_brief' | 'avoid_ventilation';
  headline: string;
  bestWindowLabel: string;
  bestWindowAvgPm25: number | null;
  explanation: string;
}

export function computeVentilationWindow(hourly: HourlyAirPoint[]): VentilationRecommendation {
  const next24 = hourly
    .slice(0, 24)
    .filter((pt) => pt.pm2_5 !== null && !Number.isNaN(pt.pm2_5));

  if (next24.length === 0) {
    return {
      status: 'caution_brief',
      headline: 'Hourly PM2.5 data unavailable for automatic ventilation scheduling',
      bestWindowLabel: 'Unavailable',
      bestWindowAvgPm25: null,
      explanation: 'Verify outdoor visibility and local monitoring readings before opening windows for extended cross-ventilation.',
    };
  }

  let bestStartIdx = 0;
  let bestAvg = Number.POSITIVE_INFINITY;
  const windowSize = Math.min(3, next24.length);

  for (let i = 0; i <= next24.length - windowSize; i++) {
    let sum = 0;
    for (let j = 0; j < windowSize; j++) {
      sum += next24[i + j].pm2_5 ?? 0;
    }
    const avg = sum / windowSize;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestStartIdx = i;
    }
  }

  const startHour = next24[bestStartIdx].time.slice(11, 16) || next24[bestStartIdx].time;
  const endPoint = next24[Math.min(next24.length - 1, bestStartIdx + windowSize - 1)];
  const endHour = endPoint.time.slice(11, 16) || endPoint.time;
  const roundedAvg = Math.round(bestAvg * 10) / 10;

  if (roundedAvg <= 15) {
    return {
      status: 'favorable',
      headline: 'Natural cross-ventilation is favorable during the lowest-PM2.5 window',
      bestWindowLabel: `${startHour} – ${endHour} (local)`,
      bestWindowAvgPm25: roundedAvg,
      explanation: `Forecast PM2.5 averages ${roundedAvg} µg/m³ during this window, aligning with WHO 24-hour guidelines (15 µg/m³). Open opposite windows for 15–30 minutes to flush indoor CO2 and VOCs.`,
    };
  }
  if (roundedAvg <= 35) {
    return {
      status: 'caution_brief',
      headline: 'Use brief targeted ventilation paired with mechanical filtration',
      bestWindowLabel: `${startHour} – ${endHour} (local)`,
      bestWindowAvgPm25: roundedAvg,
      explanation: `The cleanest forecast window averages ${roundedAvg} µg/m³ PM2.5. Limit natural airing to 10–15 minutes during that period and run a HEPA purifier afterward to capture infiltrated particulates.`,
    };
  }
  return {
    status: 'avoid_ventilation',
    headline: 'Keep windows sealed — outdoor PM2.5 remains elevated all 24 hours',
    bestWindowLabel: `Lowest relative window: ${startHour} – ${endHour}`,
    bestWindowAvgPm25: roundedAvg,
    explanation: `Even the lowest 3-hour window averages ${roundedAvg} µg/m³ PM2.5. Keep exterior windows closed, seal obvious door drafts, and rely on continuous recirculating HEPA filtration indoors.`,
  };
}

export interface HepaSizingResult {
  roomVolumeM3: number;
  recommendedCadrM3h: number;
  recommendedCadrCfm: number;
  achTarget: number;
  notes: string;
}

/**
 * Calculates recommended HEPA Clean Air Delivery Rate (CADR) for a target of 4.8 Air Changes per Hour (ACH),
 * consistent with AHAM 2/3 rule and EPA/ASHRAE clean-air room recommendations.
 */
export function calculateHepaSizing(
  lengthMeters: number,
  widthMeters: number,
  ceilingHeightMeters: number = 2.6,
  severeSmogMode: boolean = false
): HepaSizingResult {
  const safeL = Math.max(1, Math.min(50, lengthMeters));
  const safeW = Math.max(1, Math.min(50, widthMeters));
  const safeH = Math.max(2, Math.min(8, ceilingHeightMeters));
  const achTarget = severeSmogMode ? 6.0 : 4.8;
  const roomVolumeM3 = Math.round(safeL * safeW * safeH * 10) / 10;
  const recommendedCadrM3h = Math.ceil(roomVolumeM3 * achTarget);
  const recommendedCadrCfm = Math.ceil(recommendedCadrM3h / 1.699);

  return {
    roomVolumeM3,
    recommendedCadrM3h,
    recommendedCadrCfm,
    achTarget,
    notes: severeSmogMode
      ? 'Severe-smog sizing targets 6.0 ACH to rapidly remove fine PM2.5 infiltration. Verify true HEPA (H13/H14) or MERV-13+ media without ionizers/ozone generators.'
      : 'Standard clean-air room sizing targets 4.8 ACH (AHAM guideline). Avoid ozone-generating air cleaners; verify published smoke CADR ratings.',
  };
}

export interface FamilyGuidanceBlock {
  profile: FamilyProfile;
  title: string;
  sensitivityNote: string;
  keyActions: string[];
  outdoorThresholdUsAqi: number;
  disclaimer: string;
}

export function getFamilySafetyGuidance(
  profile: FamilyProfile,
  usAqi: number | null
): FamilyGuidanceBlock {
  const effectiveAqi = usAqi ?? 0;
  const elevated = effectiveAqi > 100;
  const severe = effectiveAqi > 150;

  const baseDisclaimer =
    'Informational environmental guidance only — not medical advice or diagnosis. Consult a qualified healthcare professional for personal health conditions or persistent respiratory symptoms.';

  switch (profile) {
    case 'children':
      return {
        profile,
        title: 'Children & School-Age Guidance',
        sensitivityNote:
          'Children breathe more air per kilogram of body weight than adults and often engage in active outdoor play, increasing particulate dose.',
        outdoorThresholdUsAqi: 100,
        keyActions: severe
          ? [
              'Move recess, sports practice, and active play indoors into a HEPA-filtered room.',
              'If commuting to school outdoors, choose lower-traffic side streets away from idling vehicles and consider child-sized well-fitting particulate respirators where age-appropriate.',
              'Keep bedroom windows closed overnight during winter temperature inversions.',
            ]
          : elevated
          ? [
              'Shorten vigorous outdoor play sessions and schedule outdoor breaks during afternoon hours when inversions lift.',
              'Monitor local school air quality policies and prefer indoor gym facilities when US AQI exceeds 100.',
              'Run a true HEPA purifier in sleeping spaces during evening smog peaks.',
            ]
          : [
              'Current outdoor levels allow normal play; check hourly forecasts before late-evening winter inversions.',
              'Encourage walking or cycling on low-traffic residential routes rather than idling drop-off lanes.',
            ],
        disclaimer: baseDisclaimer,
      };

    case 'older_adults':
      return {
        profile,
        title: 'Older Adults Guidance',
        sensitivityNote:
          'Fine particulate matter (PM2.5) and nitrogen dioxide can place added strain on cardiovascular and respiratory systems in older adults.',
        outdoorThresholdUsAqi: 100,
        keyActions: severe
          ? [
              'Postpone outdoor morning walks until afternoon dispersion improves or switch to gentle indoor movement.',
              'Maintain a designated clean-air living room with continuous HEPA filtration and sealed window gaps.',
              'Combine essential errands into a single low-exposure trip and avoid busy arterial intersections.',
            ]
          : elevated
          ? [
              'Shift morning walks to midday/early afternoon when winter smog typically disperses.',
              'Keep indoor cooking exhaust fans running and avoid incense, candles, or indoor solid-fuel smoke.',
              'Check air quality updates before leaving home and take slower pacing outdoors.',
            ]
          : [
              'Outdoor conditions are generally supportive for light-to-moderate walking; verify evening forecasts.',
              'Use clean-air windows for brief indoor airing to maintain fresh indoor air.',
            ],
        disclaimer: baseDisclaimer,
      };

    case 'respiratory_sensitive':
      return {
        profile,
        title: 'Respiratory-Sensitive Individuals',
        sensitivityNote:
          'People with heightened airway sensitivity can react to fine particles (PM2.5), coarse dust (PM10), NO2, and ozone at lower thresholds than the general public.',
        outdoorThresholdUsAqi: 75,
        keyActions: severe
          ? [
              'Prioritize staying indoors in a room with true HEPA filtration (4.8–6 ACH) and avoid ozone-producing ionizers.',
              'Wear a well-fitted N95/KN95/FFP2 respirator without an exhalation valve issue if outdoor transit is unavoidable.',
              'Eliminate indoor combustion triggers: use range hoods vented outdoors, wet-mop dust instead of dry sweeping, and avoid fragrances or smoke.',
              'Follow your clinician-prepared personal action plan if symptoms appear.',
            ]
          : elevated
          ? [
              'Avoid strenuous outdoor exercise near roadways and shift errands to lowest-PM2.5 forecast hours.',
              'Run mechanical HEPA air cleaners continuously on medium-high speed in bedrooms and workspaces.',
              'Keep windows closed during early morning and late evening winter inversion peaks.',
            ]
          : [
              'Conditions are currently more favorable; continue checking hourly NO2 and PM2.5 trends before prolonged outdoor activity.',
              'Check HEPA pre-filters and keep kitchen exhaust fans active during high-heat cooking.',
            ],
        disclaimer: baseDisclaimer,
      };

    default:
      return {
        profile: 'general',
        title: 'General Household Guidance',
        sensitivityNote:
          'Even healthy adults benefit from reducing cumulative exposure to winter smog episodes and minimizing indoor particle spikes.',
        outdoorThresholdUsAqi: 150,
        keyActions: severe
          ? [
              'Move high-intensity cardio workouts indoors and keep windows closed while outdoor PM2.5 exceeds 55 µg/m³.',
              'Operate HEPA air cleaners or a DIY MERV-13 Corsi-Rosenthal filter box in main living areas.',
              'Reduce local emissions by shifting solo car trips to public transit, carpooling, or remote work where feasible.',
            ]
          : elevated
          ? [
              'Time outdoor runs or brisk walks for the lowest-PM2.5 afternoon window shown in the hourly forecast.',
              'Use range hoods while cooking and wet-wipe indoor surfaces to prevent resuspended dust.',
              'Combine errands or take public transit to help lower neighborhood tailpipe pollution.',
            ]
          : [
              'Air quality supports regular outdoor routines; take advantage of clean-air hours for natural home ventilation.',
              'Maintain sustainable commuting habits to help prevent winter pollution buildup.',
            ],
        disclaimer: baseDisclaimer,
      };
  }
}
