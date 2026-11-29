import {
  computeDataAgeMinutes,
  isDataStale,
  pm25ToUsAqi,
} from '../../src/shared/aqiUtils.ts';
import type {
  AirQualityPayload,
  CommunityMapPayload,
  DailyAirForecast,
  GeoLocation,
  HourlyAirPoint,
  MonitoringStation,
  PollutantReading,
  WeatherContext,
} from '../../src/shared/types.ts';
import { safeLog } from '../config/security.ts';
import { apiCache, hashCacheKey } from './cache.ts';

const FETCH_TIMEOUT_MS = 7000;
const inFlightRequests = new Map<string, Promise<unknown>>();

function deduplicateInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = fn().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

export function computeUtcMeasuredIso(
  rawTime: string | undefined,
  utcOffsetSeconds: number | undefined,
  fallbackIso: string
): string {
  if (!rawTime) return fallbackIso;
  if (rawTime.endsWith('Z')) return rawTime;
  const offsetSec = typeof utcOffsetSeconds === 'number' ? utcOffsetSeconds : 0;
  const localAsUtcMs = Date.parse(`${rawTime}:00Z`);
  if (Number.isNaN(localAsUtcMs)) return fallbackIso;
  return new Date(localAsUtcMs - offsetSec * 1000).toISOString();
}

export const PRESET_LOCATIONS: GeoLocation[] = [
  {
    id: 'delhi-in',
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    countryCode: 'IN',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
    population: 32941000,
  },
  {
    id: 'lahore-pk',
    name: 'Lahore',
    admin1: 'Punjab',
    country: 'Pakistan',
    countryCode: 'PK',
    latitude: 31.5204,
    longitude: 74.3587,
    timezone: 'Asia/Karachi',
    population: 13979000,
  },
  {
    id: 'beijing-cn',
    name: 'Beijing',
    admin1: 'Beijing',
    country: 'China',
    countryCode: 'CN',
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: 'Asia/Shanghai',
    population: 21893000,
  },
  {
    id: 'london-gb',
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    countryCode: 'GB',
    latitude: 51.5074,
    longitude: -0.1278,
    timezone: 'Europe/London',
    population: 8982000,
  },
  {
    id: 'los-angeles-us',
    name: 'Los Angeles',
    admin1: 'California',
    country: 'United States',
    countryCode: 'US',
    latitude: 34.0522,
    longitude: -118.2437,
    timezone: 'America/Los_Angeles',
    population: 3898747,
  },
  {
    id: 'warsaw-pl',
    name: 'Warsaw',
    admin1: 'Masovian',
    country: 'Poland',
    countryCode: 'PL',
    latitude: 52.2297,
    longitude: 21.0122,
    timezone: 'Europe/Warsaw',
    population: 1860281,
  },
  {
    id: 'kathmandu-np',
    name: 'Kathmandu',
    admin1: 'Bagmati',
    country: 'Nepal',
    countryCode: 'NP',
    latitude: 27.7172,
    longitude: 85.324,
    timezone: 'Asia/Kathmandu',
    population: 1442271,
  },
  {
    id: 'seoul-kr',
    name: 'Seoul',
    admin1: 'Seoul',
    country: 'South Korea',
    countryCode: 'KR',
    latitude: 37.5665,
    longitude: 126.978,
    timezone: 'Asia/Seoul',
    population: 9776000,
  },
];

async function fetchJsonWithTimeout<T>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AirAware-AI/1.0',
        ...headers,
      },
    });
    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status} from ${new URL(url).hostname}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchLocations(query: string): Promise<{
  results: GeoLocation[];
  cached: boolean;
  source: string;
}> {
  const normalized = query.trim().toLowerCase();
  const cacheKey = hashCacheKey('geo', normalized);
  const cached = apiCache.get(cacheKey) as GeoLocation[] | undefined;
  if (cached) {
    return { results: cached, cached: true, source: 'Open-Meteo Geocoding API (cached)' };
  }

  return deduplicateInFlight(cacheKey, async () => {
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query.trim()
      )}&count=8&language=en&format=json`;
      const data = await fetchJsonWithTimeout<{
        results?: Array<{
          id: number;
          name: string;
          admin1?: string;
          country?: string;
          country_code?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
          population?: number;
        }>;
      }>(url);

      const results: GeoLocation[] = (data.results || []).map((item) => ({
        id: String(item.id),
        name: item.name,
        admin1: item.admin1,
        country: item.country || 'Unknown',
        countryCode: item.country_code || '',
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: item.timezone || 'UTC',
        population: item.population,
      }));

      apiCache.set(cacheKey, results, 60 * 60 * 1000); // 1 hour
      return { results, cached: false, source: 'Open-Meteo Geocoding API' };
    } catch (err) {
      safeLog('warn', 'Geocoding upstream unavailable, checking curated presets', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      const matched = PRESET_LOCATIONS.filter(
        (loc) =>
          loc.name.toLowerCase().includes(normalized) ||
          loc.country.toLowerCase().includes(normalized)
      );
      return {
        results: matched,
        cached: false,
        source: 'Local Preset Directory (Upstream Geocoding Unavailable)',
      };
    }
  });
}

function classifyPollutant(
  value: number | null,
  moderateThreshold: number,
  elevatedThreshold: number,
  highThreshold: number
): PollutantReading['status'] {
  if (value === null || Number.isNaN(value)) return 'unavailable';
  if (value <= moderateThreshold) return 'low';
  if (value <= elevatedThreshold) return 'moderate';
  if (value <= highThreshold) return 'elevated';
  return 'high';
}

function assessInversionRisk(
  tempC: number | null,
  windKmh: number | null,
  pressureHpa: number | null
): { risk: WeatherContext['inversionRisk']; explanation: string } {
  if (windKmh === null && tempC === null) {
    return {
      risk: 'unknown',
      explanation: 'Insufficient meteorological readings to assess winter thermal inversion trapping.',
    };
  }
  const lowWind = windKmh !== null && windKmh <= 8;
  const veryLowWind = windKmh !== null && windKmh <= 4.5;
  const coolTemp = tempC !== null && tempC <= 14;
  const highPressure = pressureHpa !== null && pressureHpa >= 1018;

  if (veryLowWind && (coolTemp || highPressure)) {
    return {
      risk: 'high',
      explanation:
        'Calm surface winds combined with cool temperatures or high atmospheric pressure favor shallow thermal inversions that trap smog near ground level.',
    };
  }
  if (lowWind || (coolTemp && highPressure)) {
    return {
      risk: 'moderate',
      explanation:
        'Light winds may slow pollutant dispersion during early morning and late evening hours.',
    };
  }
  return {
    risk: 'low',
    explanation:
      'Active surface winds support stronger vertical mixing and pollutant dispersion.',
  };
}

function findDominantPollutant(pollutants: PollutantReading[]): string {
  const pm25 = pollutants.find((p) => p.key === 'pm2_5')?.value;
  const pm10 = pollutants.find((p) => p.key === 'pm10')?.value;
  const no2 = pollutants.find((p) => p.key === 'no2')?.value;
  const o3 = pollutants.find((p) => p.key === 'o3')?.value;
  const so2 = pollutants.find((p) => p.key === 'so2')?.value;

  const ratios: Array<{ label: string; ratio: number }> = [];
  if (pm25 !== null && pm25 !== undefined) ratios.push({ label: 'PM2.5', ratio: pm25 / 15 });
  if (pm10 !== null && pm10 !== undefined) ratios.push({ label: 'PM10', ratio: pm10 / 45 });
  if (no2 !== null && no2 !== undefined) ratios.push({ label: 'NO2', ratio: no2 / 25 });
  if (o3 !== null && o3 !== undefined) ratios.push({ label: 'O3', ratio: o3 / 100 });
  if (so2 !== null && so2 !== undefined) ratios.push({ label: 'SO2', ratio: so2 / 40 });

  if (ratios.length === 0) return 'Unavailable';
  ratios.sort((a, b) => b.ratio - a.ratio);
  return ratios[0].label;
}

function buildDailyForecast(hourly: HourlyAirPoint[]): DailyAirForecast[] {
  const byDay = new Map<string, HourlyAirPoint[]>();
  for (const pt of hourly) {
    const day = pt.time.slice(0, 10);
    if (!day) continue;
    const list = byDay.get(day) || [];
    list.push(pt);
    byDay.set(day, list);
  }

  const daily: DailyAirForecast[] = [];
  for (const [date, pts] of byDay.entries()) {
    const aqis = pts.map((p) => p.usAqi).filter((v): v is number => v !== null);
    const pm25s = pts.map((p) => p.pm2_5).filter((v): v is number => v !== null);
    const pm10s = pts.map((p) => p.pm10).filter((v): v is number => v !== null);
    const no2s = pts.map((p) => p.no2).filter((v): v is number => v !== null);

    const avgPm25 =
      pm25s.length > 0
        ? Math.round((pm25s.reduce((a, b) => a + b, 0) / pm25s.length) * 10) / 10
        : null;
    const avgPm10 =
      pm10s.length > 0
        ? Math.round((pm10s.reduce((a, b) => a + b, 0) / pm10s.length) * 10) / 10
        : null;
    const avgNo2 =
      no2s.length > 0 ? no2s.reduce((a, b) => a + b, 0) / no2s.length : null;

    let dominantPollutant = 'Unavailable';
    if (avgPm25 !== null || avgPm10 !== null || avgNo2 !== null) {
      const scores = [
        { k: 'PM2.5', s: (avgPm25 ?? 0) / 15 },
        { k: 'PM10', s: (avgPm10 ?? 0) / 45 },
        { k: 'NO2', s: (avgNo2 ?? 0) / 25 },
      ].sort((a, b) => b.s - a.s);
      dominantPollutant = scores[0].k;
    }

    daily.push({
      date,
      maxUsAqi: aqis.length > 0 ? Math.max(...aqis) : null,
      minUsAqi: aqis.length > 0 ? Math.min(...aqis) : null,
      avgPm2_5: avgPm25,
      maxPm2_5: pm25s.length > 0 ? Math.round(Math.max(...pm25s) * 10) / 10 : null,
      avgPm10,
      dominantPollutant,
    });
  }

  return daily.slice(0, 5);
}

function buildSimulatedFallbackPayload(
  location: GeoLocation,
  reason: string
): AirQualityPayload {
  const now = new Date();
  const measuredAt = now.toISOString();
  const hourly: HourlyAirPoint[] = [];
  for (let i = 0; i < 48; i++) {
    const t = new Date(now.getTime() + i * 3600 * 1000);
    const hourOfDay = t.getUTCHours();
    // Diurnal winter smog simulation wave clearly labeled as simulated
    const wave = Math.sin(((hourOfDay - 6) / 24) * Math.PI * 2);
    const pm25 = Math.round((42 + wave * 16) * 10) / 10;
    const pm10 = Math.round((74 + wave * 24) * 10) / 10;
    const usAqi = pm25ToUsAqi(pm25);
    hourly.push({
      time: t.toISOString().slice(0, 16),
      usAqi,
      europeanAqi: usAqi ? Math.round(usAqi * 0.65) : null,
      pm2_5: pm25,
      pm10,
      no2: Math.round((34 + wave * 8) * 10) / 10,
      o3: Math.round((48 - wave * 12) * 10) / 10,
    });
  }

  const pollutants: PollutantReading[] = [
    {
      key: 'pm2_5',
      label: 'Fine Particulate Matter',
      chemicalFormula: 'PM2.5',
      value: hourly[0].pm2_5,
      unit: 'µg/m³',
      whoGuideline24h: 15,
      whoGuidelineNote: 'WHO 2021 24-hour guideline: 15 µg/m³',
      status: classifyPollutant(hourly[0].pm2_5, 15, 35.4, 55.4),
    },
    {
      key: 'pm10',
      label: 'Coarse Particulate Matter',
      chemicalFormula: 'PM10',
      value: hourly[0].pm10,
      unit: 'µg/m³',
      whoGuideline24h: 45,
      whoGuidelineNote: 'WHO 2021 24-hour guideline: 45 µg/m³',
      status: classifyPollutant(hourly[0].pm10, 45, 100, 150),
    },
    {
      key: 'no2',
      label: 'Nitrogen Dioxide',
      chemicalFormula: 'NO₂',
      value: hourly[0].no2,
      unit: 'µg/m³',
      whoGuideline24h: 25,
      whoGuidelineNote: 'WHO 2021 24-hour guideline: 25 µg/m³',
      status: classifyPollutant(hourly[0].no2, 25, 50, 100),
    },
    {
      key: 'so2',
      label: 'Sulphur Dioxide',
      chemicalFormula: 'SO₂',
      value: null,
      unit: 'µg/m³',
      whoGuideline24h: 40,
      whoGuidelineNote: 'WHO 2021 24-hour guideline: 40 µg/m³',
      status: 'unavailable',
    },
    {
      key: 'o3',
      label: 'Ground-Level Ozone',
      chemicalFormula: 'O₃',
      value: hourly[0].o3,
      unit: 'µg/m³',
      whoGuideline24h: 100,
      whoGuidelineNote: 'WHO 2021 8-hour peak guideline: 100 µg/m³',
      status: classifyPollutant(hourly[0].o3, 60, 100, 140),
    },
    {
      key: 'co',
      label: 'Carbon Monoxide',
      chemicalFormula: 'CO',
      value: null,
      unit: 'µg/m³',
      whoGuideline24h: 4000,
      whoGuidelineNote: 'WHO 2021 24-hour guideline: 4000 µg/m³',
      status: 'unavailable',
    },
  ];

  return {
    location,
    measuredAt,
    fetchedAt: measuredAt,
    dataAgeMinutes: 0,
    isStale: false,
    isSimulatedFallback: true,
    fallbackReason: reason,
    sources: [
      {
        name: 'Simulated Offline Fallback (Not Live Sensor Data)',
        url: '',
        type: 'simulated_fallback',
        coverage: 'Synthetic winter diurnal profile used only because live API was unreachable.',
      },
    ],
    current: {
      usAqi: hourly[0].usAqi,
      europeanAqi: hourly[0].europeanAqi,
      dominantPollutant: 'PM2.5',
      pollutants,
      weather: {
        temperatureC: 11.4,
        relativeHumidityPct: 68,
        windSpeedKmh: 5.2,
        windDirectionDeg: 310,
        surfacePressureHpa: 1019,
        inversionRisk: 'moderate',
        inversionExplanation: 'Simulated fallback weather context while live weather API is unreachable.',
      },
    },
    hourly,
    daily: buildDailyForecast(hourly),
  };
}

export async function getAirQualityData(location: GeoLocation): Promise<{
  payload: AirQualityPayload;
  cached: boolean;
}> {
  const latKey = location.latitude.toFixed(3);
  const lonKey = location.longitude.toFixed(3);
  const cacheKey = hashCacheKey('aq', { latKey, lonKey });
  const cached = apiCache.get(cacheKey) as AirQualityPayload | undefined;
  if (cached) {
    return { payload: cached, cached: true };
  }

  return deduplicateInFlight(cacheKey, async () => {
    const aqUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality` +
      `?latitude=${location.latitude}&longitude=${location.longitude}` +
      `&current=us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide` +
      `&hourly=us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone` +
      `&forecast_days=5&timezone=auto`;

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${location.latitude}&longitude=${location.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure` +
      `&timezone=auto`;

    try {
      const [aqData, weatherResult] = await Promise.all([
        fetchJsonWithTimeout<{
          timezone?: string;
          utc_offset_seconds?: number;
          current?: {
            time?: string;
            us_aqi?: number | null;
            european_aqi?: number | null;
            pm2_5?: number | null;
            pm10?: number | null;
            nitrogen_dioxide?: number | null;
            sulphur_dioxide?: number | null;
            ozone?: number | null;
            carbon_monoxide?: number | null;
          };
          hourly?: {
            time?: string[];
            us_aqi?: (number | null)[];
            european_aqi?: (number | null)[];
            pm2_5?: (number | null)[];
            pm10?: (number | null)[];
            nitrogen_dioxide?: (number | null)[];
            ozone?: (number | null)[];
          };
        }>(aqUrl),
        fetchJsonWithTimeout<{
          current?: {
            temperature_2m?: number | null;
            relative_humidity_2m?: number | null;
            wind_speed_10m?: number | null;
            wind_direction_10m?: number | null;
            surface_pressure?: number | null;
          };
        }>(weatherUrl).catch(() => null),
      ]);

      const fetchedAt = new Date().toISOString();
      const cur = aqData.current || {};
      const rawTime = cur.time;
      const measuredAt = rawTime ? rawTime : fetchedAt;
      const measuredUtcIso = computeUtcMeasuredIso(
        rawTime,
        aqData.utc_offset_seconds,
        fetchedAt
      );
      const dataAgeMinutes = computeDataAgeMinutes(measuredUtcIso);
      const stale = isDataStale(measuredUtcIso);

    const safeNum = (v: number | null | undefined): number | null =>
      typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;

    const pm2_5 = safeNum(cur.pm2_5);
    const pm10 = safeNum(cur.pm10);
    const no2 = safeNum(cur.nitrogen_dioxide);
    const so2 = safeNum(cur.sulphur_dioxide);
    const o3 = safeNum(cur.ozone);
    const co = safeNum(cur.carbon_monoxide);

    const pollutants: PollutantReading[] = [
      {
        key: 'pm2_5',
        label: 'Fine Particulate Matter',
        chemicalFormula: 'PM2.5',
        value: pm2_5,
        unit: 'µg/m³',
        whoGuideline24h: 15,
        whoGuidelineNote: 'WHO 2021 24-hour guideline: 15 µg/m³',
        status: classifyPollutant(pm2_5, 15, 35.4, 55.4),
      },
      {
        key: 'pm10',
        label: 'Coarse Particulate Matter',
        chemicalFormula: 'PM10',
        value: pm10,
        unit: 'µg/m³',
        whoGuideline24h: 45,
        whoGuidelineNote: 'WHO 2021 24-hour guideline: 45 µg/m³',
        status: classifyPollutant(pm10, 45, 100, 150),
      },
      {
        key: 'no2',
        label: 'Nitrogen Dioxide',
        chemicalFormula: 'NO₂',
        value: no2,
        unit: 'µg/m³',
        whoGuideline24h: 25,
        whoGuidelineNote: 'WHO 2021 24-hour guideline: 25 µg/m³',
        status: classifyPollutant(no2, 25, 50, 100),
      },
      {
        key: 'so2',
        label: 'Sulphur Dioxide',
        chemicalFormula: 'SO₂',
        value: so2,
        unit: 'µg/m³',
        whoGuideline24h: 40,
        whoGuidelineNote: 'WHO 2021 24-hour guideline: 40 µg/m³',
        status: classifyPollutant(so2, 20, 40, 80),
      },
      {
        key: 'o3',
        label: 'Ground-Level Ozone',
        chemicalFormula: 'O₃',
        value: o3,
        unit: 'µg/m³',
        whoGuideline24h: 100,
        whoGuidelineNote: 'WHO 2021 8-hour peak guideline: 100 µg/m³',
        status: classifyPollutant(o3, 60, 100, 140),
      },
      {
        key: 'co',
        label: 'Carbon Monoxide',
        chemicalFormula: 'CO',
        value: co,
        unit: 'µg/m³',
        whoGuideline24h: 4000,
        whoGuidelineNote: 'WHO 2021 24-hour guideline: 4000 µg/m³',
        status: classifyPollutant(co, 1000, 4000, 10000),
      },
    ];

    const wCur = weatherResult?.current;
    const tempC = safeNum(wCur?.temperature_2m);
    const humidity = safeNum(wCur?.relative_humidity_2m);
    const windKmh = safeNum(wCur?.wind_speed_10m);
    const windDir = safeNum(wCur?.wind_direction_10m);
    const pressure = safeNum(wCur?.surface_pressure);
    const inversion = assessInversionRisk(tempC, windKmh, pressure);

    const hourlyRaw = aqData.hourly || {};
    const times = hourlyRaw.time || [];
    const hourly: HourlyAirPoint[] = [];
    for (let i = 0; i < Math.min(times.length, 120); i++) {
      hourly.push({
        time: times[i],
        usAqi: safeNum(hourlyRaw.us_aqi?.[i]),
        europeanAqi: safeNum(hourlyRaw.european_aqi?.[i]),
        pm2_5: safeNum(hourlyRaw.pm2_5?.[i]),
        pm10: safeNum(hourlyRaw.pm10?.[i]),
        no2: safeNum(hourlyRaw.nitrogen_dioxide?.[i]),
        o3: safeNum(hourlyRaw.ozone?.[i]),
      });
    }

    const payload: AirQualityPayload = {
      location: {
        ...location,
        timezone: aqData.timezone || location.timezone,
      },
      measuredAt,
      fetchedAt,
      dataAgeMinutes,
      isStale: stale,
      isSimulatedFallback: false,
      sources: [
        {
          name: 'Open-Meteo Air Quality API (CAMS Global & European Atmospheric Composition)',
          url: 'https://open-meteo.com/en/docs/air-quality-api',
          type: 'reanalysis_forecast',
          coverage: 'Hourly 11km–40km gridded pollutant reanalysis and 5-day forecast',
        },
        {
          name: 'Open-Meteo Weather Forecast API',
          url: 'https://open-meteo.com/en/docs',
          type: 'reanalysis_forecast',
          coverage: 'Surface temperature, wind speed/direction, humidity, and pressure',
        },
      ],
      current: {
        usAqi: safeNum(cur.us_aqi) ?? pm25ToUsAqi(pm2_5),
        europeanAqi: safeNum(cur.european_aqi),
        dominantPollutant: findDominantPollutant(pollutants),
        pollutants,
        weather: {
          temperatureC: tempC,
          relativeHumidityPct: humidity,
          windSpeedKmh: windKmh,
          windDirectionDeg: windDir,
          surfacePressureHpa: pressure,
          inversionRisk: inversion.risk,
          inversionExplanation: inversion.explanation,
        },
      },
      hourly,
      daily: buildDailyForecast(hourly),
    };

    apiCache.set(cacheKey, payload, 10 * 60 * 1000); // 10 min TTL
    return { payload, cached: false };
  } catch (err) {
    const reason =
      err instanceof Error
        ? `Live Open-Meteo API unavailable (${err.message}). Displaying clearly labeled simulated fallback data.`
        : 'Live Open-Meteo API unavailable. Displaying clearly labeled simulated fallback data.';
    safeLog('warn', 'Air quality upstream failed; returning labeled simulated fallback', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return {
      payload: buildSimulatedFallbackPayload(location, reason),
      cached: false,
    };
    }
  });
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export async function getCommunityStations(
  latitude: number,
  longitude: number,
  locationName: string
): Promise<{ payload: CommunityMapPayload; cached: boolean }> {
  const cacheKey = hashCacheKey('stations', {
    lat: latitude.toFixed(2),
    lon: longitude.toFixed(2),
  });
  const cached = apiCache.get(cacheKey) as CommunityMapPayload | undefined;
  if (cached) {
    return { payload: cached, cached: true };
  }

  return deduplicateInFlight(cacheKey, async () => {
  const openAqKey = process.env.OPENAQ_API_KEY?.trim();
  const openAqConfigured = Boolean(openAqKey);
  const stations: MonitoringStation[] = [];
  const fetchedAt = new Date().toISOString();

  // 1. Attempt real OpenAQ v3 ground monitoring stations when API key is configured
  if (openAqConfigured && openAqKey) {
    try {
      const openAqUrl = `https://api.openaq.org/v3/locations?coordinates=${latitude},${longitude}&radius=25000&limit=10`;
      const data = await fetchJsonWithTimeout<{
        results?: Array<{
          id: number;
          name?: string;
          provider?: { name?: string };
          coordinates?: { latitude: number; longitude: number };
          datetimeLast?: { utc?: string };
          sensors?: Array<{
            id: number;
            parameter?: { name?: string; units?: string };
          }>;
        }>;
      }>(openAqUrl, { 'X-API-Key': openAqKey }, 6500);

      const locations = (data.results || []).slice(0, 8);
      // Fetch latest measurements for up to 6 stations in parallel
      await Promise.all(
        locations.slice(0, 6).map(async (loc) => {
          if (!loc.coordinates) return;
          let latestValues: Array<{ parameter: string; value: number | null; unit: string }> = [];
          let lastTime = loc.datetimeLast?.utc || null;

          try {
            const latestUrl = `https://api.openaq.org/v3/locations/${loc.id}/latest`;
            const latestResp = await fetchJsonWithTimeout<{
              results?: Array<{
                sensorsId: number;
                value: number;
                datetime?: { utc?: string };
              }>;
            }>(latestUrl, { 'X-API-Key': openAqKey }, 4500);

            const sensorMap = new Map(
              (loc.sensors || []).map((s) => [
                s.id,
                {
                  name: s.parameter?.name?.toUpperCase() || 'UNKNOWN',
                  unit: s.parameter?.units || 'µg/m³',
                },
              ])
            );

            latestValues = (latestResp.results || []).map((r) => {
              if (!lastTime && r.datetime?.utc) lastTime = r.datetime.utc;
              const info = sensorMap.get(r.sensorsId);
              return {
                parameter: info?.name || 'SENSOR',
                value: Number.isFinite(r.value) ? Math.round(r.value * 10) / 10 : null,
                unit: info?.unit || 'µg/m³',
              };
            });
          } catch {
            // Keep sensor metadata even if latest endpoint times out
            latestValues = (loc.sensors || []).map((s) => ({
              parameter: s.parameter?.name?.toUpperCase() || 'UNKNOWN',
              value: null,
              unit: s.parameter?.units || 'µg/m³',
            }));
          }

          const pm25Reading = latestValues.find(
            (v) => v.parameter === 'PM25' || v.parameter === 'PM2.5'
          )?.value;
          const usAqiEstimate = pm25ToUsAqi(pm25Reading);
          const stale = lastTime ? isDataStale(lastTime) : true;
          const isHotspot =
            !stale &&
            ((pm25Reading !== null && pm25Reading !== undefined && pm25Reading > 35.4) ||
              (usAqiEstimate !== null && usAqiEstimate > 100));

          stations.push({
            id: `openaq-${loc.id}`,
            name: loc.name || `OpenAQ Station #${loc.id}`,
            provider: loc.provider?.name || 'OpenAQ Network',
            source: 'OpenAQ',
            latitude: loc.coordinates.latitude,
            longitude: loc.coordinates.longitude,
            distanceKm: haversineKm(
              latitude,
              longitude,
              loc.coordinates.latitude,
              loc.coordinates.longitude
            ),
            measuredAt: lastTime,
            isStale: stale,
            isHotspot,
            hotspotReason: isHotspot
              ? `Measured PM2.5 (${pm25Reading} µg/m³) exceeds EPA sensitive threshold (35.4 µg/m³).`
              : undefined,
            usAqiEstimate,
            parameters: latestValues,
            coverageSummary:
              latestValues.length > 0
                ? latestValues.map((p) => p.parameter).join(', ')
                : 'No active sensor readings reported',
          });
        })
      );
    } catch (err) {
      safeLog('warn', 'OpenAQ v3 lookup failed, falling back to Open-Meteo regional grid points', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  // 2. If OpenAQ returned no live stations (e.g. OPENAQ_API_KEY not set or remote region),
  // query real Open-Meteo multi-point regional grid around the city (Center + N/E/S/W ~12km offsets).
  let isSimulatedFallback = false;
  if (stations.length === 0) {
    const gridOffsets = [
      { label: `${locationName} Central Grid`, dLat: 0, dLon: 0 },
      { label: `${locationName} North Sector`, dLat: 0.11, dLon: 0.01 },
      { label: `${locationName} East Sector`, dLat: 0.01, dLon: 0.12 },
      { label: `${locationName} South Sector`, dLat: -0.11, dLon: -0.01 },
      { label: `${locationName} West Sector`, dLat: -0.01, dLon: -0.12 },
    ];

    try {
      const lats = gridOffsets.map((g) => (latitude + g.dLat).toFixed(4)).join(',');
      const lons = gridOffsets.map((g) => (longitude + g.dLon).toFixed(4)).join(',');
      const multiUrl =
        `https://air-quality-api.open-meteo.com/v1/air-quality` +
        `?latitude=${lats}&longitude=${lons}` +
        `&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&timezone=UTC`;

      const raw = await fetchJsonWithTimeout<
        | Array<{
            latitude: number;
            longitude: number;
            current?: {
              time?: string;
              us_aqi?: number | null;
              pm2_5?: number | null;
              pm10?: number | null;
              nitrogen_dioxide?: number | null;
              ozone?: number | null;
            };
          }>
        | {
            latitude: number;
            longitude: number;
            current?: {
              time?: string;
              us_aqi?: number | null;
              pm2_5?: number | null;
              pm10?: number | null;
              nitrogen_dioxide?: number | null;
              ozone?: number | null;
            };
          }
      >(multiUrl, {}, 7000);

      const list = Array.isArray(raw) ? raw : [raw];
      list.forEach((pt, idx) => {
        const meta = gridOffsets[idx] || { label: `Grid Point ${idx + 1}`, dLat: 0, dLon: 0 };
        const cur = pt.current || {};
        const pm25 = typeof cur.pm2_5 === 'number' ? Math.round(cur.pm2_5 * 10) / 10 : null;
        const pm10 = typeof cur.pm10 === 'number' ? Math.round(cur.pm10 * 10) / 10 : null;
        const no2 =
          typeof cur.nitrogen_dioxide === 'number'
            ? Math.round(cur.nitrogen_dioxide * 10) / 10
            : null;
        const o3 = typeof cur.ozone === 'number' ? Math.round(cur.ozone * 10) / 10 : null;
        const usAqi =
          typeof cur.us_aqi === 'number' ? Math.round(cur.us_aqi) : pm25ToUsAqi(pm25);

        const measuredAt = cur.time ? `${cur.time}:00Z` : fetchedAt;
        const stale = isDataStale(measuredAt);
        const isHotspot =
          !stale && ((pm25 !== null && pm25 > 35.4) || (usAqi !== null && usAqi > 100));

        stations.push({
          id: `om-grid-${idx}`,
          name: meta.label,
          provider: 'Open-Meteo CAMS Atmospheric Grid',
          source: 'Open-Meteo Regional Grid',
          latitude: pt.latitude,
          longitude: pt.longitude,
          distanceKm: haversineKm(latitude, longitude, pt.latitude, pt.longitude),
          measuredAt,
          isStale: stale,
          isHotspot,
          hotspotReason: isHotspot
            ? `Real CAMS grid reading exceeds EPA sensitive threshold (US AQI ${usAqi ?? 'N/A'}, PM2.5 ${pm25 ?? 'N/A'} µg/m³).`
            : undefined,
          usAqiEstimate: usAqi,
          parameters: [
            { parameter: 'PM2.5', value: pm25, unit: 'µg/m³' },
            { parameter: 'PM10', value: pm10, unit: 'µg/m³' },
            { parameter: 'NO2', value: no2, unit: 'µg/m³' },
            { parameter: 'O3', value: o3, unit: 'µg/m³' },
          ],
          coverageSummary: 'PM2.5, PM10, NO2, O3 (gridded reanalysis)',
        });
      });
    } catch (err) {
      safeLog('warn', 'Open-Meteo regional grid fetch failed', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      isSimulatedFallback = true;
    }
  }

  const hotspotCount = stations.filter((s) => s.isHotspot).length;
  const coverageNote = openAqConfigured
    ? stations.some((s) => s.source === 'OpenAQ')
      ? 'Showing live OpenAQ v3 ground monitoring stations within 25 km.'
      : 'OpenAQ API key is configured, but no active ground stations reported within 25 km; displaying real Open-Meteo regional atmospheric grid points.'
    : 'Displaying live Open-Meteo regional atmospheric grid monitoring nodes (12 km radius). Set optional OPENAQ_API_KEY on the server to overlay individual OpenAQ v3 ground reference sensors.';

  const payload: CommunityMapPayload = {
    center: {
      latitude,
      longitude,
      name: locationName,
    },
    fetchedAt,
    isSimulatedFallback,
    openAqConfigured,
    stationCount: stations.length,
    hotspotCount,
    coverageNote,
    stations,
  };

  if (!isSimulatedFallback) {
    apiCache.set(cacheKey, payload, 15 * 60 * 1000); // 15 min TTL
  }
  return { payload, cached: false };
  });
}
