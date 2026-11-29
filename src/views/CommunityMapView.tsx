import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  MapPin,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import { getAqiSeverity } from '../shared/aqiUtils.ts';
import type {
  CommunityMapPayload,
  GeoLocation,
  MonitoringStation,
} from '../shared/types.ts';

interface CommunityMapViewProps {
  location: GeoLocation;
}

export const CommunityMapView: React.FC<CommunityMapViewProps> = ({ location }) => {
  const [data, setData] = useState<CommunityMapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<MonitoringStation | null>(null);
  const [zoom, setZoom] = useState(1);

  const loadStations = async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiClient.getStations(location, signal);
      setData(payload);
      setSelectedStation(payload.stations[0] || null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Unable to fetch monitoring stations.'
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadStations(controller.signal);
    return () => controller.abort();
  }, [location.latitude, location.longitude]);

  // Project lat/lon onto SVG coordinate space [60..540] x [50..310]
  const projected = useMemo(() => {
    if (!data || data.stations.length === 0) return [];
    const lats = data.stations.map((s) => s.latitude);
    const lons = data.stations.map((s) => s.longitude);
    const centerLat = data.center.latitude;
    const centerLon = data.center.longitude;

    const maxLatDiff = Math.max(
      0.08,
      ...lats.map((lat) => Math.abs(lat - centerLat))
    );
    const maxLonDiff = Math.max(
      0.08,
      ...lons.map((lon) => Math.abs(lon - centerLon))
    );
    const span = Math.max(maxLatDiff, maxLonDiff) / zoom;

    return data.stations.map((station) => {
      const x = 300 + ((station.longitude - centerLon) / (span * 1.35)) * 220;
      const y = 180 - ((station.latitude - centerLat) / (span * 1.35)) * 125;
      return {
        station,
        x: Math.max(40, Math.min(560, x)),
        y: Math.max(36, Math.min(324, y)),
      };
    });
  }, [data, zoom]);

  return (
    <div className="space-y-6">
      {/* Header & Coverage Note */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
              Community Air Quality Monitoring Map — {location.name}
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Displays real monitoring stations and regional atmospheric grid nodes with exact coordinates, timestamps, and measurement coverage. Pollution hotspots are flagged only when supported by real measured thresholds (US AQI &gt; 100 or PM2.5 &gt; 35.4 µg/m³).
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadStations()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh stations
          </button>
        </div>

        {data && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-zinc-100 pt-4 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            <span>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                Active nodes:
              </strong>{' '}
              <span className="font-mono tabular-nums">{data.stationCount}</span>
            </span>
            <span>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                Verified hotspots:
              </strong>{' '}
              <span className="font-mono tabular-nums">{data.hotspotCount}</span>
            </span>
            <span>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                OpenAQ v3 key:
              </strong>{' '}
              {data.openAqConfigured ? 'Configured' : 'Not configured (using live Open-Meteo regional grid)'}
            </span>
          </div>
        )}
      </section>

      {data && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {data.coverageNote}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Geo-Spatial Station Plot + Selected Station Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="station-map-canvas-heading"
          className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-7"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3
              id="station-map-canvas-heading"
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Spatial Coordinate Plot (Centered on {location.latitude.toFixed(3)}°,{' '}
              {location.longitude.toFixed(3)}°)
            </h3>
            <div className="flex items-center gap-1" role="group" aria-label="Map zoom controls">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.25) * 100) / 100))}
                aria-label="Zoom out map"
                className="rounded-md border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                aria-label="Zoom in map"
                className="rounded-md border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex h-80 items-center justify-center rounded-lg border border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" aria-label="Loading monitoring stations" />
            </div>
          ) : projected.length === 0 ? (
            <div className="flex h-80 items-center justify-center rounded-lg border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              No live monitoring stations reported for this coordinate radius.
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
              <svg
                viewBox="0 0 600 360"
                className="h-80 w-full"
                role="img"
                aria-label={`Interactive spatial map showing ${projected.length} air quality monitoring nodes around ${location.name}`}
              >
                {/* Clean topographic coordinate grid */}
                {[90, 180, 270].map((y) => (
                  <line
                    key={`h-${y}`}
                    x1="0"
                    y1={y}
                    x2="600"
                    y2={y}
                    stroke="currentColor"
                    className="text-zinc-200 dark:text-zinc-800"
                    strokeDasharray="4 4"
                  />
                ))}
                {[150, 300, 450].map((x) => (
                  <line
                    key={`v-${x}`}
                    x1={x}
                    y1="0"
                    x2={x}
                    y2="360"
                    stroke="currentColor"
                    className="text-zinc-200 dark:text-zinc-800"
                    strokeDasharray="4 4"
                  />
                ))}
                {/* Radius rings */}
                <circle
                  cx="300"
                  cy="180"
                  r="75"
                  fill="none"
                  stroke="currentColor"
                  className="text-zinc-300/70 dark:text-zinc-800"
                />
                <circle
                  cx="300"
                  cy="180"
                  r="145"
                  fill="none"
                  stroke="currentColor"
                  className="text-zinc-300/60 dark:text-zinc-800"
                />
                {/* Compass Labels */}
                <text x="300" y="18" textAnchor="middle" className="fill-zinc-400 font-mono text-[10px]">
                  N
                </text>
                <text x="300" y="352" textAnchor="middle" className="fill-zinc-400 font-mono text-[10px]">
                  S
                </text>
                <text x="584" y="184" textAnchor="middle" className="fill-zinc-400 font-mono text-[10px]">
                  E
                </text>
                <text x="16" y="184" textAnchor="middle" className="fill-zinc-400 font-mono text-[10px]">
                  W
                </text>

                {projected.map(({ station, x, y }) => {
                  const sev = getAqiSeverity(station.usAqiEstimate, 'us_epa');
                  const isSelected = selectedStation?.id === station.id;
                  return (
                    <g
                      key={station.id}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer"
                      onClick={() => setSelectedStation(station)}
                      tabIndex={0}
                      role="button"
                      aria-label={`${station.name}, US AQI ${station.usAqiEstimate ?? 'Unavailable'}, ${sev.label}${station.isHotspot ? ', verified hotspot' : ''}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedStation(station);
                        }
                      }}
                    >
                      {station.isHotspot && (
                        <circle
                          r="22"
                          fill={sev.chartHex}
                          fillOpacity="0.16"
                          stroke={sev.chartHex}
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        r={isSelected ? 15 : 12}
                        fill={sev.chartHex}
                        stroke={isSelected ? '#ffffff' : 'transparent'}
                        strokeWidth={isSelected ? 3 : 0}
                      />
                      <text
                        y="4"
                        textAnchor="middle"
                        className="fill-white font-mono text-[10px] font-bold"
                      >
                        {station.usAqiEstimate ?? '—'}
                      </text>
                      <text
                        y="26"
                        textAnchor="middle"
                        className="fill-zinc-700 font-sans text-[10px] font-medium dark:fill-zinc-300"
                      >
                        {station.name.length > 20
                          ? `${station.name.slice(0, 19)}…`
                          : station.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </section>

        {/* Station Detail Panel */}
        <section
          aria-labelledby="station-inspector-heading"
          className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-5"
        >
          <h3
            id="station-inspector-heading"
            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
          >
            Selected Monitoring Station Details
          </h3>

          {selectedStation ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="flex items-center gap-1.5 text-base font-bold text-zinc-900 dark:text-zinc-50">
                  <MapPin className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  {selectedStation.name}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {selectedStation.source} · {selectedStation.provider} ·{' '}
                  {selectedStation.distanceKm} km from center
                </p>
              </div>

              {selectedStation.isHotspot && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  <p className="font-semibold">Verified Elevated Hotspot</p>
                  <p className="mt-0.5">{selectedStation.hotspotReason}</p>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">US AQI Estimate</dt>
                  <dd className="mt-0.5 font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {selectedStation.usAqiEstimate ?? 'Unavailable'}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">Freshness</dt>
                  <dd className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {selectedStation.isStale ? 'Stale (>3h old)' : 'Current'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">Timestamp &amp; Coordinates</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {selectedStation.measuredAt || 'Unavailable'} ·{' '}
                    {selectedStation.latitude.toFixed(4)}, {selectedStation.longitude.toFixed(4)}
                  </dd>
                </div>
              </dl>

              <div className="border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <p className="mb-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Reported Parameters
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {selectedStation.parameters.map((p) => (
                    <div
                      key={p.parameter}
                      className="flex items-baseline justify-between rounded-md bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-950"
                    >
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {p.parameter}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                        {p.value !== null ? `${p.value} ${p.unit}` : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
              Select a monitoring marker on the map or table below to inspect measurements and coverage.
            </p>
          )}
        </section>
      </div>

      {/* Full Accessible Monitoring Station Table */}
      <section
        aria-labelledby="station-table-heading"
        className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h3
          id="station-table-heading"
          className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
        >
          Monitoring Station Directory &amp; Measurement Coverage
        </h3>
        <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Nearby air quality monitoring stations with readings, sources, and coverage
            </caption>
            <thead className="bg-zinc-50 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300">
              <tr>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Station / Node</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Data Source</th>
                <th scope="col" className="px-3.5 py-2.5 text-right font-medium">US AQI</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Status</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Coverage</th>
                <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Distance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {(data?.stations || []).map((st) => {
                const sev = getAqiSeverity(st.usAqiEstimate, 'us_epa');
                const isSelected = selectedStation?.id === st.id;
                return (
                  <tr
                    key={st.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-teal-50/70 dark:bg-teal-950/40'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                      <button
                        type="button"
                        onClick={() => setSelectedStation(st)}
                        aria-pressed={isSelected}
                        className="text-left font-medium text-teal-800 hover:underline dark:text-teal-300"
                      >
                        {st.name}
                      </button>
                    </td>
                    <td className="px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">
                      {st.source}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {st.usAqiEstimate ?? '—'}
                    </td>
                    <td className={`px-3.5 py-2.5 font-medium ${sev.textClass}`}>
                      [{sev.code}] {sev.shortLabel}
                      {st.isHotspot ? ' · Hotspot' : ''}
                    </td>
                    <td className="px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">
                      {st.coverageSummary}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                      {st.distanceKm} km
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
