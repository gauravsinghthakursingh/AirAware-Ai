import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarClock,
  Calculator,
  Home,
  LayoutDashboard,
  Loader2,
  Map as MapIcon,
  Menu,
  Moon,
  Settings,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { apiClient } from './services/apiClient.ts';
import type {
  AirQualityPayload,
  AppSettings,
  GeoLocation,
  NavigationTab,
} from './shared/types.ts';
import { DashboardView } from './views/DashboardView.tsx';

// Code splitting for secondary modules to keep initial bundle lightweight
const AssistantView = lazy(() =>
  import('./views/AssistantView.tsx').then((m) => ({ default: m.AssistantView }))
);
const IndoorAirView = lazy(() =>
  import('./views/IndoorAirView.tsx').then((m) => ({ default: m.IndoorAirView }))
);
const DailyPlannerView = lazy(() =>
  import('./views/DailyPlannerView.tsx').then((m) => ({ default: m.DailyPlannerView }))
);
const ImpactSimulatorView = lazy(() =>
  import('./views/ImpactSimulatorView.tsx').then((m) => ({ default: m.ImpactSimulatorView }))
);
const CommunityMapView = lazy(() =>
  import('./views/CommunityMapView.tsx').then((m) => ({ default: m.CommunityMapView }))
);
const ReportsView = lazy(() =>
  import('./views/ReportsView.tsx').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView.tsx').then((m) => ({ default: m.SettingsView }))
);

const DEFAULT_LOCATION: GeoLocation = {
  id: 'delhi-in',
  name: 'New Delhi',
  admin1: 'Delhi',
  country: 'India',
  countryCode: 'IN',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

const DEFAULT_SETTINGS: AppSettings = {
  familyProfile: 'general',
  aqiStandard: 'us_epa',
  unitSystem: 'metric',
  lowBandwidthMode: false,
  theme: 'light',
  onboardingDismissed: false,
};

const NAV_ITEMS: {
  id: NavigationTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'indoor', label: 'Indoor Air', icon: Home },
  { id: 'planner', label: 'Daily Planner', icon: CalendarClock },
  { id: 'simulator', label: 'Impact Simulator', icon: Calculator },
  { id: 'map', label: 'Community Map', icon: MapIcon },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem('airaware_settings_v1');
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSavedLocation(): GeoLocation {
  try {
    const raw = localStorage.getItem('airaware_location_v1');
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.latitude === 'number' &&
      typeof parsed?.longitude === 'number' &&
      typeof parsed?.name === 'string'
    ) {
      return parsed;
    }
    return DEFAULT_LOCATION;
  } catch {
    return DEFAULT_LOCATION;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerCloseRef = useRef<HTMLButtonElement>(null);
  const wasMobileMenuOpen = useRef(false);
  const [settings, setSettings] = useState<AppSettings>(loadSavedSettings);
  const [location, setLocation] = useState<GeoLocation>(loadSavedLocation);
  const [presets, setPresets] = useState<GeoLocation[]>([DEFAULT_LOCATION]);
  const [airQuality, setAirQuality] = useState<AirQualityPayload | null>(null);
  const [aqLoading, setAqLoading] = useState(true);
  const [aqError, setAqError] = useState<string | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  const isDark =
    settings.theme === 'dark' || (settings.theme === 'system' && systemPrefersDark);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Listen to OS theme preference changes
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('airaware_settings_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleSelectLocation = useCallback((loc: GeoLocation) => {
    setLocation(loc);
    try {
      localStorage.setItem('airaware_location_v1', JSON.stringify(loc));
    } catch {
      // ignore
    }
  }, []);

  // Load curated preset cities
  useEffect(() => {
    apiClient
      .getPresetLocations()
      .then((res) => {
        if (res.presets.length > 0) setPresets(res.presets);
      })
      .catch(() => {});
  }, []);

  const fetchAirQuality = useCallback(
    async (target: GeoLocation, signal?: AbortSignal) => {
      setAqLoading(true);
      setAqError(null);
      try {
        const payload = await apiClient.getAirQuality(target, signal);
        setAirQuality(payload);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setAqError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve air quality readings right now.'
        );
      } finally {
        if (!signal?.aborted) {
          setAqLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAirQuality(location, controller.signal);
    return () => controller.abort();
  }, [location, fetchAirQuality]);

  // Manage mobile drawer keyboard Escape dismissal and focus move/restore (WCAG 2.2 AA)
  useEffect(() => {
    if (mobileMenuOpen) {
      wasMobileMenuOpen.current = true;
      mobileDrawerCloseRef.current?.focus();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setMobileMenuOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
    if (wasMobileMenuOpen.current) {
      wasMobileMenuOpen.current = false;
      mobileMenuTriggerRef.current?.focus();
    }
  }, [mobileMenuOpen]);

  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];

  const handleNavigate = (tab: NavigationTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* WCAG Skip Link */}
      <a
        href="#main-content"
        className="skip-link rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-md"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen">
        {/* Desktop Sidebar Navigation (256px) */}
        <aside
          aria-label="Primary sidebar"
          className="hidden w-64 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:flex"
        >
          <div className="flex h-16 items-center gap-2.5 border-b border-zinc-200 px-6 dark:border-zinc-800">
            <Wind className="h-5 w-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              AirAware AI
            </span>
          </div>

          <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-zinc-200 p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <p className="font-medium text-zinc-700 dark:text-zinc-300">
              Breathe Smarter. Live Healthier.
            </p>
            <p className="mt-0.5 text-[11px]">
              Build Cleaner Communities.
            </p>
          </div>
        </aside>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav-drawer"
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <div
              className="fixed inset-0 bg-zinc-950/50"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white dark:bg-zinc-900">
              <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800">
                <span className="flex items-center gap-2 font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                  <Wind className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  AirAware AI
                </span>
                <button
                  ref={mobileDrawerCloseRef}
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav aria-label="Mobile navigation" className="flex-1 space-y-1 p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-3 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Clean 3-Zone Top Header Bar */}
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-zinc-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 dark:border-zinc-800 dark:bg-zinc-900/95">
            {/* Zone 1: Mobile Menu Trigger + Breadcrumb */}
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={mobileMenuTriggerRef}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 lg:hidden dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
                <span className="hidden whitespace-nowrap font-medium text-zinc-500 sm:inline dark:text-zinc-400">
                  AirAware AI
                </span>
                <span className="hidden text-zinc-300 sm:inline dark:text-zinc-700" aria-hidden="true">
                  /
                </span>
                <h1 className="truncate font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  {activeNavMeta.label}
                </h1>
              </nav>
            </div>

            {/* Zone 2: Concise Active Location Context (unboxed text) */}
            <div className="hidden items-center gap-2 text-xs text-zinc-500 md:flex dark:text-zinc-400">
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {location.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                US AQI {airQuality?.current.usAqi ?? '—'}
              </span>
            </div>

            {/* Zone 3: Primary Theme Action */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateSettings({ theme: isDark ? 'light' : 'dark' })
                }
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {isDark ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    Light
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-zinc-600" aria-hidden="true" />
                    Dark
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Main Workspace */}
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
          >
            <ErrorBoundary>
              <Suspense
                fallback={
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex h-64 items-center justify-center rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <Loader2 className="h-6 w-6 animate-spin text-teal-600" aria-hidden="true" />
                    <span className="sr-only">Loading module</span>
                  </div>
                }
              >
                {activeTab === 'dashboard' && (
                  <DashboardView
                    location={location}
                    presets={presets}
                    airQuality={airQuality}
                    loading={aqLoading}
                    error={aqError}
                    settings={settings}
                    isDark={isDark}
                    onSelectLocation={handleSelectLocation}
                    onRefresh={() => fetchAirQuality(location)}
                    onUpdateSettings={updateSettings}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeTab === 'assistant' && (
                  <AssistantView
                    airQuality={airQuality}
                    profile={settings.familyProfile}
                    onChangeProfile={(familyProfile) =>
                      updateSettings({ familyProfile })
                    }
                  />
                )}

                {activeTab === 'indoor' && (
                  <IndoorAirView
                    airQuality={airQuality}
                    profile={settings.familyProfile}
                    onChangeProfile={(familyProfile) =>
                      updateSettings({ familyProfile })
                    }
                  />
                )}

                {activeTab === 'planner' && (
                  <DailyPlannerView
                    airQuality={airQuality}
                    profile={settings.familyProfile}
                    onChangeProfile={(familyProfile) =>
                      updateSettings({ familyProfile })
                    }
                  />
                )}

                {activeTab === 'simulator' && (
                  <ImpactSimulatorView
                    unitSystem={settings.unitSystem}
                    isDark={isDark}
                    lowBandwidth={settings.lowBandwidthMode}
                  />
                )}

                {activeTab === 'map' && <CommunityMapView location={location} />}

                {activeTab === 'reports' && (
                  <ReportsView
                    locationName={location.name}
                    isDark={isDark}
                    lowBandwidth={settings.lowBandwidthMode}
                  />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    settings={settings}
                    onUpdateSettings={updateSettings}
                  />
                )}
              </Suspense>
            </ErrorBoundary>
          </main>

          <footer className="border-t border-zinc-200 bg-white px-6 py-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <span>
                AirAware AI · Breathe Smarter. Live Healthier. Build Cleaner Communities.
              </span>
              <span>
                Measured data from Open-Meteo &amp; OpenAQ · Informational guidance only, not medical advice.
              </span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
