import React, { useEffect, useState } from 'react';
import { Database, Globe, Monitor, Moon, Sun, Zap } from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import type {
  AppSettings,
  AqiStandard,
  FamilyProfile,
  ThemeMode,
  UnitSystem,
} from '../shared/types.ts';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [health, setHealth] = useState<{
    capabilities: {
      geminiConfigured: boolean;
      openAqKeyConfigured: boolean;
      storageMode: 'postgresql' | 'memory-local';
    };
    cache: {
      entries: number;
      hits: number;
      misses: number;
      hitRatio: number;
    };
  } | null>(null);

  useEffect(() => {
    apiClient
      .getHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
          Preferences &amp; Accessibility Settings
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Configure household sensitivity defaults, air quality index standards, display theme, and low-bandwidth optimization.
        </p>

        <div className="mt-6 divide-y divide-zinc-100 dark:divide-zinc-800">
          {/* Theme */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Color Theme
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                WCAG 2.2 AA contrast-paired Light and Dark charcoal surfaces
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as { id: ThemeMode; label: string; icon: typeof Sun }[]
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: id })}
                  aria-pressed={settings.theme === id}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.theme === id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Family Safety Mode */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <label
                htmlFor="settings-family-profile"
                className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100"
              >
                Default Family Safety Mode
              </label>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tailors dashboard briefs, indoor recommendations, and Gemini AI guidance
              </p>
            </div>
            <select
              id="settings-family-profile"
              value={settings.familyProfile}
              onChange={(e) =>
                onUpdateSettings({
                  familyProfile: e.target.value as FamilyProfile,
                })
              }
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="general">General Household</option>
              <option value="children">Children</option>
              <option value="older_adults">Older Adults</option>
              <option value="respiratory_sensitive">Respiratory-Sensitive</option>
            </select>
          </div>

          {/* AQI Standard */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Air Quality Index Standard
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Choose between US EPA AQI (0–500) and European Air Quality Index (0–100+)
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
              {(
                [
                  { id: 'us_epa', label: 'US EPA AQI' },
                  { id: 'european_eaqi', label: 'European EAQI' },
                ] as { id: AqiStandard; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ aqiStandard: opt.id })}
                  aria-pressed={settings.aqiStandard === opt.id}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.aqiStandard === opt.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Units */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Measurement Units
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Applies to weather readings and environmental impact distance/fuel displays
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
              {(
                [
                  { id: 'metric', label: 'Metric (°C, km, L)' },
                  { id: 'imperial', label: 'Imperial (°F, mi, gal)' },
                ] as { id: UnitSystem; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ unitSystem: opt.id })}
                  aria-pressed={settings.unitSystem === opt.id}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.unitSystem === opt.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Low-Bandwidth & Reduced Motion Mode */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Zap className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                Low-Bandwidth &amp; Minimal Motion Mode
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Disables chart transitions and minimizes client rendering overhead on slow networks
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.lowBandwidthMode}
              onClick={() =>
                onUpdateSettings({ lowBandwidthMode: !settings.lowBandwidthMode })
              }
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                settings.lowBandwidthMode
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'border border-zinc-200 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300'
              }`}
            >
              {settings.lowBandwidthMode ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>
      </section>

      {/* Transparent Server Integration Configuration Overview (Never exposes secrets) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Backend Integrations &amp; Data Persistence
          </h3>
        </div>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Credentials are managed strictly on the server via environment secrets and are never exposed to the browser.
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="flex items-center gap-1.5 font-medium text-zinc-500 dark:text-zinc-400">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" /> Environmental APIs
            </dt>
            <dd className="mt-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
              Open-Meteo Live · OpenAQ{' '}
              {health?.capabilities.openAqKeyConfigured ? 'v3 Key Active' : 'Optional Key Unset'}
            </dd>
          </div>

          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="font-medium text-zinc-500 dark:text-zinc-400">
              Persistence Engine
            </dt>
            <dd className="mt-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
              {health?.capabilities.storageMode === 'postgresql'
                ? 'PostgreSQL (Connected)'
                : 'Local Memory Store (Set DATABASE_URL for PostgreSQL)'}
            </dd>
          </div>

          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="font-medium text-zinc-500 dark:text-zinc-400">
              Server API Cache Efficiency
            </dt>
            <dd className="mt-1.5 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {health
                ? `${health.cache.entries} cached · ${health.cache.hitRatio}% hit rate`
                : 'Loading...'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
};
