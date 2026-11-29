import React, { Suspense, lazy } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  Droplets,
  Gauge,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import { LocationSearchBar } from '../components/LocationSearchBar.tsx';

const HourlyTrendChart = lazy(() =>
  import('../components/AqiCharts.tsx').then((m) => ({ default: m.HourlyTrendChart }))
);
const DailyForecastChart = lazy(() =>
  import('../components/AqiCharts.tsx').then((m) => ({ default: m.DailyForecastChart }))
);
import {
  computeVentilationWindow,
  getAqiSeverity,
  getFamilySafetyGuidance,
} from '../shared/aqiUtils.ts';
import type {
  AirQualityPayload,
  AppSettings,
  FamilyProfile,
  GeoLocation,
  NavigationTab,
} from '../shared/types.ts';

interface DashboardViewProps {
  location: GeoLocation;
  presets: GeoLocation[];
  airQuality: AirQualityPayload | null;
  loading: boolean;
  error: string | null;
  settings: AppSettings;
  isDark: boolean;
  onSelectLocation: (loc: GeoLocation) => void;
  onRefresh: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onNavigate: (tab: NavigationTab) => void;
}

const PROFILE_OPTIONS: { value: FamilyProfile; label: string }[] = [
  { value: 'general', label: 'General Household' },
  { value: 'children', label: 'Children' },
  { value: 'older_adults', label: 'Older Adults' },
  { value: 'respiratory_sensitive', label: 'Respiratory-Sensitive' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  location,
  presets,
  airQuality,
  loading,
  error,
  settings,
  isDark,
  onSelectLocation,
  onRefresh,
  onUpdateSettings,
  onNavigate,
}) => {
  const activeAqi =
    settings.aqiStandard === 'european_eaqi'
      ? airQuality?.current.europeanAqi ?? null
      : airQuality?.current.usAqi ?? null;

  const severity = getAqiSeverity(activeAqi, settings.aqiStandard);
  const ventilation = computeVentilationWindow(airQuality?.hourly || []);
  const familyGuidance = getFamilySafetyGuidance(
    settings.familyProfile,
    airQuality?.current.usAqi ?? null
  );

  const formatTemp = (c: number | null) => {
    if (c === null) return 'Unavailable';
    if (settings.unitSystem === 'imperial') {
      return `${Math.round((c * 9) / 5 + 32)} °F`;
    }
    return `${c} °C`;
  };

  const formatWind = (kmh: number | null) => {
    if (kmh === null) return 'Unavailable';
    if (settings.unitSystem === 'imperial') {
      return `${Math.round(kmh * 0.621371 * 10) / 10} mph`;
    }
    return `${kmh} km/h`;
  };

  const aqiPercent =
    activeAqi === null
      ? 0
      : Math.min(
          100,
          Math.round(
            (activeAqi / (settings.aqiStandard === 'european_eaqi' ? 120 : 300)) * 100
          )
        );

  return (
    <div className="space-y-6">
      {/* Inline Non-Blocking Onboarding Banner */}
      {!settings.onboardingDismissed && (
        <section
          aria-label="Welcome onboarding"
          className="rounded-xl border border-teal-200 bg-teal-50/70 p-5 dark:border-teal-900/60 dark:bg-teal-950/30"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                Welcome to AirAware AI — Breathe Smarter. Live Healthier.
              </h2>
              <p className="max-w-3xl text-sm text-zinc-700 dark:text-zinc-300">
                Select your city and household profile below to tailor live winter smog readings, indoor ventilation windows, Gemini AI daily routines, and transparent CO₂e impact simulations.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Household profile:
                </span>
                {PROFILE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ familyProfile: opt.value })}
                    aria-pressed={settings.familyProfile === opt.value}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      settings.familyProfile === opt.value
                        ? 'bg-teal-700 text-white dark:bg-teal-600'
                        : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ onboardingDismissed: true })}
              aria-label="Dismiss welcome guide"
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-teal-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-teal-900/50 dark:hover:text-zinc-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Location Search & Controls */}
      <section
        aria-label="Location search"
        className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <LocationSearchBar
          selectedLocation={location}
          presets={presets}
          onSelectLocation={onSelectLocation}
        />
      </section>

      {/* Data Quality / Stale / Simulated Fallback Alerts */}
      {airQuality?.isSimulatedFallback && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Simulated Fallback Data Active</p>
            <p className="mt-0.5 text-xs opacity-90">
              {airQuality.fallbackReason ||
                'Upstream environmental API was unreachable. Values shown are labeled simulated fallback estimates, not live sensor measurements.'}
            </p>
          </div>
        </div>
      )}

      {airQuality?.isStale && !airQuality.isSimulatedFallback && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Stale Air Quality Reading Detected</p>
            <p className="mt-0.5 text-xs opacity-90">
              Latest timestamp is {airQuality.dataAgeMinutes} minutes old (exceeds 180-minute freshness threshold). Check local conditions before vigorous outdoor activity.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="whitespace-nowrap rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Dominant Focal Anchor: Live AQI & Atmospheric Inversion Hero */}
      <section
        aria-labelledby="current-aqi-heading"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Measured Air Quality ·{' '}
                {settings.aqiStandard === 'european_eaqi'
                  ? 'European AQI (EAQI)'
                  : 'US EPA AQI Standard'}
              </p>
              <h2
                id="current-aqi-heading"
                className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
              >
                {location.name}
                {location.country ? `, ${location.country}` : ''}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div
                className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800"
                role="group"
                aria-label="AQI reporting standard"
              >
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ aqiStandard: 'us_epa' })}
                  aria-pressed={settings.aqiStandard === 'us_epa'}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    settings.aqiStandard === 'us_epa'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  US EPA
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ aqiStandard: 'european_eaqi' })}
                  aria-pressed={settings.aqiStandard === 'european_eaqi'}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    settings.aqiStandard === 'european_eaqi'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  EU EAQI
                </button>
              </div>

              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                aria-label="Refresh air quality readings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
            </div>
          </div>

          {loading && !airQuality ? (
            <div className="mt-6 space-y-4" aria-busy="true" aria-label="Loading air quality data">
              <div className="h-16 w-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-4 w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-16 w-full animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-6">
                <div className="flex items-baseline gap-4">
                  <span
                    className={`font-mono text-6xl font-bold tracking-tight tabular-nums ${severity.textClass}`}
                  >
                    {activeAqi !== null ? activeAqi : '—'}
                  </span>
                  <div>
                    <p className={`text-lg font-semibold ${severity.textClass}`}>
                      [{severity.code}] {severity.label}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Scale: {severity.rangeText} · Dominant pollutant:{' '}
                      <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                        {airQuality?.current.dominantPollutant || 'Unavailable'}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="text-right text-xs text-zinc-500 dark:text-zinc-400">
                  <p className="font-mono tabular-nums">
                    Measured: {airQuality?.measuredAt.replace('T', ' ') || 'Unavailable'}
                  </p>
                  <p className="mt-0.5">
                    Source:{' '}
                    {airQuality?.sources[0]?.name || 'Open-Meteo Air Quality API'}
                  </p>
                </div>
              </div>

              {/* Accessible non-color-dependent severity meter */}
              <div className="space-y-1.5">
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
                  role="meter"
                  aria-label="Air quality severity index"
                  aria-valuenow={activeAqi ?? 0}
                  aria-valuemin={0}
                  aria-valuemax={settings.aqiStandard === 'european_eaqi' ? 120 : 300}
                  aria-valuetext={`${activeAqi ?? 'Unavailable'}, ${severity.label}`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${aqiPercent}%`,
                      backgroundColor: severity.chartHex,
                    }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                  <span>0 Good</span>
                  <span>
                    {settings.aqiStandard === 'european_eaqi' ? '40 Fair' : '100 Moderate'}
                  </span>
                  <span>
                    {settings.aqiStandard === 'european_eaqi' ? '80 Poor' : '200 Unhealthy'}
                  </span>
                  <span>
                    {settings.aqiStandard === 'european_eaqi' ? '100+ Extreme' : '300+ Hazardous'}
                  </span>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {severity.advisory}
              </p>

              {/* Ventilation & Quick Next Actions */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Cleanest Ventilation Window:
                  </span>{' '}
                  <span className="font-mono tabular-nums">{ventilation.bestWindowLabel}</span>
                  {ventilation.bestWindowAvgPm25 !== null && (
                    <span> · Avg PM2.5 {ventilation.bestWindowAvgPm25} µg/m³</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('assistant')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    Ask Gemini AI
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('planner')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Build Daily Routine
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Weather Dispersion & Family Safety Mode Brief */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Winter Smog Meteorology &amp; Inversion Risk
            </h3>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <Thermometer className="h-3.5 w-3.5" aria-hidden="true" /> Temperature
                </dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatTemp(airQuality?.current.weather.temperatureC ?? null)}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <Wind className="h-3.5 w-3.5" aria-hidden="true" /> Wind Speed
                </dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatWind(airQuality?.current.weather.windSpeedKmh ?? null)}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <Droplets className="h-3.5 w-3.5" aria-hidden="true" /> Humidity
                </dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {airQuality?.current.weather.relativeHumidityPct !== null &&
                  airQuality?.current.weather.relativeHumidityPct !== undefined
                    ? `${airQuality.current.weather.relativeHumidityPct}%`
                    : 'Unavailable'}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <Gauge className="h-3.5 w-3.5" aria-hidden="true" /> Pressure
                </dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {airQuality?.current.weather.surfacePressureHpa !== null &&
                  airQuality?.current.weather.surfacePressureHpa !== undefined
                    ? `${airQuality.current.weather.surfacePressureHpa} hPa`
                    : 'Unavailable'}
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Compass className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                Inversion Trapping Risk:{' '}
                <span className="capitalize">
                  {airQuality?.current.weather.inversionRisk || 'unknown'}
                </span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {airQuality?.current.weather.inversionExplanation ||
                  'Weather dispersion analysis loads alongside current pollutant readings.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Family Safety Mode
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('indoor')}
                className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
              >
                Full guide
              </button>
            </div>
            <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Active profile: {familyGuidance.title}
            </p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
              {familyGuidance.keyActions.slice(0, 2).map((act, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-teal-700 dark:text-teal-400" aria-hidden="true">
                    0{i + 1}.
                  </span>
                  <span>{act}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-zinc-500 dark:text-zinc-400">
              Informational guidance only — not medical diagnosis.
            </p>
          </div>
        </div>
      </section>

      {/* Pollutant Breakdown Grid (6 Core Pollutants, Null-Safe) */}
      <section aria-labelledby="pollutants-heading">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3
            id="pollutants-heading"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
          >
            Measured Pollutant Concentrations
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Missing readings are shown as Unavailable and never fabricated · Reference: WHO 2021 AQG
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(airQuality?.current.pollutants || []).map((pol) => {
            const statusTextMap: Record<typeof pol.status, string> = {
              low: 'Within guideline',
              moderate: 'Moderate',
              elevated: 'Elevated',
              high: 'High alert',
              unavailable: 'Unavailable',
            };
            const statusColorMap: Record<typeof pol.status, string> = {
              low: 'text-emerald-700 dark:text-emerald-400',
              moderate: 'text-teal-700 dark:text-teal-400',
              elevated: 'text-amber-700 dark:text-amber-400',
              high: 'text-rose-700 dark:text-rose-400',
              unavailable: 'text-zinc-500 dark:text-zinc-400',
            };

            return (
              <div
                key={pol.key}
                className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {pol.chemicalFormula}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {pol.label}
                    </p>
                  </div>
                  <span className={`text-xs font-medium ${statusColorMap[pol.status]}`}>
                    {statusTextMap[pol.status]}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {pol.value !== null ? pol.value : '—'}
                  </span>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {pol.value !== null ? pol.unit : 'No sensor data'}
                  </span>
                </div>

                <p className="mt-2 border-t border-zinc-100 pt-2 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  {pol.whoGuidelineNote}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Chart.js Visualizations (Lazy-loaded for fast initial paint) */}
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2" aria-busy="true">
            <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
            <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <HourlyTrendChart
            hourly={airQuality?.hourly || []}
            standard={settings.aqiStandard}
            isDark={isDark}
            lowBandwidth={settings.lowBandwidthMode}
          />
          <DailyForecastChart
            daily={airQuality?.daily || []}
            isDark={isDark}
            lowBandwidth={settings.lowBandwidthMode}
          />
        </div>
      </Suspense>

      {/* Data Attribution Footer Strip */}
      {airQuality && (
        <section
          aria-label="Data source attribution"
          className="rounded-xl border border-zinc-200 bg-white px-5 py-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-medium text-zinc-900 dark:text-zinc-200">
                Data Attribution:
              </strong>{' '}
              {airQuality.sources.map((s) => s.name).join(' · ')}
            </span>
            <span className="font-mono tabular-nums">
              Coordinates: {airQuality.location.latitude.toFixed(4)},{' '}
              {airQuality.location.longitude.toFixed(4)} · Timezone:{' '}
              {airQuality.location.timezone}
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
