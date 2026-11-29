import type {
  AirQualityPayload,
  CommunityChallenge,
  CommunityMapPayload,
  DailyActionLog,
  DailyRoutinePlan,
  FamilyProfile,
  GeminiAssistantResponse,
  GeoLocation,
  ImpactReportSummary,
  ImpactSimulationInput,
  ImpactSimulationResult,
} from '../shared/types.ts';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'AirAware-Client',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      `Server returned a non-JSON response (HTTP ${response.status}).`,
      response.status
    );
  }

  if (!response.ok) {
    const errMsg =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new ApiError(errMsg, response.status);
  }

  return data as T;
}

export function buildAirContextSummary(data: AirQualityPayload | null) {
  if (!data) {
    return {
      locationName: 'Unknown Location',
      usAqi: null,
      europeanAqi: null,
      pm2_5: null,
      pm10: null,
      no2: null,
      so2: null,
      o3: null,
      co: null,
    };
  }
  const getVal = (key: string) =>
    data.current.pollutants.find((p) => p.key === key)?.value ?? null;

  return {
    locationName: `${data.location.name}${data.location.country ? `, ${data.location.country}` : ''}`,
    measuredAt: data.measuredAt,
    isStale: data.isStale,
    isSimulatedFallback: data.isSimulatedFallback,
    usAqi: data.current.usAqi,
    europeanAqi: data.current.europeanAqi,
    pm2_5: getVal('pm2_5'),
    pm10: getVal('pm10'),
    no2: getVal('no2'),
    so2: getVal('so2'),
    o3: getVal('o3'),
    co: getVal('co'),
    temperatureC: data.current.weather.temperatureC,
    windSpeedKmh: data.current.weather.windSpeedKmh,
    relativeHumidityPct: data.current.weather.relativeHumidityPct,
    inversionRisk: data.current.weather.inversionRisk,
    sources: data.sources.map((s) => s.name),
  };
}

export const apiClient = {
  getHealth() {
    return requestJson<{
      status: string;
      service: string;
      timestamp: string;
      capabilities: {
        geminiConfigured: boolean;
        openAqKeyConfigured: boolean;
        storageMode: 'postgresql' | 'memory-local';
      };
      cache: {
        entries: number;
        maxEntries: number;
        hits: number;
        misses: number;
        hitRatio: number;
      };
    }>('/api/health');
  },

  getPresetLocations() {
    return requestJson<{ presets: GeoLocation[] }>('/api/locations/presets');
  },

  searchLocations(query: string, signal?: AbortSignal) {
    return requestJson<{
      results: GeoLocation[];
      cached: boolean;
      source: string;
    }>(`/api/locations/search?q=${encodeURIComponent(query)}`, { signal });
  },

  getAirQuality(location: GeoLocation, signal?: AbortSignal) {
    const params = new URLSearchParams({
      lat: String(location.latitude),
      lon: String(location.longitude),
      name: location.name,
      country: location.country,
      timezone: location.timezone,
    });
    return requestJson<AirQualityPayload>(`/api/air-quality?${params.toString()}`, {
      signal,
    });
  },

  getStations(location: GeoLocation, signal?: AbortSignal) {
    const params = new URLSearchParams({
      lat: String(location.latitude),
      lon: String(location.longitude),
      name: location.name,
    });
    return requestJson<CommunityMapPayload>(`/api/stations?${params.toString()}`, {
      signal,
    });
  },

  askAssistant(
    question: string,
    profile: FamilyProfile,
    airQuality: AirQualityPayload | null
  ) {
    return requestJson<GeminiAssistantResponse>('/api/ai/assist', {
      method: 'POST',
      body: JSON.stringify({
        question,
        profile,
        airContext: buildAirContextSummary(airQuality),
      }),
    });
  },

  generateRoutine(
    profile: FamilyProfile,
    commuteMode: 'car' | 'public_transit' | 'walk_cycle' | 'mixed' | 'remote',
    airQuality: AirQualityPayload | null
  ) {
    return requestJson<DailyRoutinePlan>('/api/ai/routine', {
      method: 'POST',
      body: JSON.stringify({
        profile,
        commuteMode,
        airContext: buildAirContextSummary(airQuality),
        hourlySummary: (airQuality?.hourly || []).slice(0, 24).map((h) => ({
          time: h.time,
          usAqi: h.usAqi,
          pm2_5: h.pm2_5,
        })),
      }),
    });
  },

  calculateImpact(input: ImpactSimulationInput) {
    return requestJson<ImpactSimulationResult>('/api/simulator/calculate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getReports() {
    return requestJson<ImpactReportSummary>('/api/reports');
  },

  createAction(payload: {
    title: string;
    category: DailyActionLog['category'];
    estimatedCo2Kg: number;
    notes?: string;
  }) {
    return requestJson<DailyActionLog>('/api/reports/actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleAction(id: string, completed: boolean) {
    return requestJson<DailyActionLog>(`/api/reports/actions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    });
  },

  deleteAction(id: string) {
    return requestJson<void>(`/api/reports/actions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  updateChallenge(id: string, joined: boolean, progressDays?: number) {
    return requestJson<CommunityChallenge>(
      `/api/reports/challenges/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ joined, progressDays }),
      }
    );
  },

  logSimulation(input: ImpactSimulationInput) {
    return requestJson<{ action: DailyActionLog; calculation: ImpactSimulationResult }>(
      '/api/reports/log-simulation',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
};
