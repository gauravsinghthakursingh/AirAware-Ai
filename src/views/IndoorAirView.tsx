import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fan,
  Flame,
  Info,
  Shield,
  Sliders,
  Wind,
} from 'lucide-react';
import {
  calculateHepaSizing,
  computeVentilationWindow,
  getFamilySafetyGuidance,
} from '../shared/aqiUtils.ts';
import type { AirQualityPayload, FamilyProfile } from '../shared/types.ts';

interface IndoorAirViewProps {
  airQuality: AirQualityPayload | null;
  profile: FamilyProfile;
  onChangeProfile: (p: FamilyProfile) => void;
}

const HOUSEHOLD_GUIDES = [
  {
    id: 'kitchen',
    title: 'Kitchen Exhaust & Cooking Emissions',
    icon: Flame,
    summary:
      'High-heat frying, gas burners, and charring can briefly push indoor PM2.5 and NO₂ above severe outdoor smog levels.',
    steps: [
      'Turn on a ducted range hood vented outdoors 5 minutes before cooking and keep it running 10–15 minutes afterward.',
      'Use back burners whenever possible — range hoods capture significantly more plume from rear elements.',
      'Prefer induction, electric kettles, pressure cookers, or lids over open-flame high-smoke searing on smog days.',
    ],
  },
  {
    id: 'dust',
    title: 'Dust Reduction Without Resuspension',
    icon: Wind,
    summary:
      'Dry brooms and feather dusters kick settled PM10 and heavy-metal-laden urban dust back into the breathing zone.',
    steps: [
      'Wet-mop hard floors and wipe surfaces with damp microfiber cloths rather than dry sweeping.',
      'Use a vacuum equipped with a sealed true HEPA exhaust filter; empty dust canisters outdoors if possible.',
      'Adopt a strict shoes-off entryway policy and launder entryway mats weekly during winter smog season.',
    ],
  },
  {
    id: 'smoke',
    title: 'Indoor Smoke & Combustion Prevention',
    icon: AlertTriangle,
    summary:
      'Eliminating indoor particle sources is often more impactful than filtration alone.',
    steps: [
      'Avoid burning candles, incense, mosquito coils, or indoor solid fuels (wood/coal) when outdoor ventilation is restricted.',
      'Maintain a strictly smoke-free and vape-free indoor environment, including near open doors or balconies.',
      'Inspect gas water heaters and furnaces annually for proper flue drafting and install a UL-listed CO alarm.',
    ],
  },
  {
    id: 'maintenance',
    title: 'Filter Maintenance & Budget-Friendly Upgrades',
    icon: Sliders,
    summary:
      'Clogged filters lose airflow (CADR) rapidly during sustained winter smog episodes.',
    steps: [
      'Vacuum or rinse washable pre-filters every 2–4 weeks; replace true HEPA cartridges every 6–12 months (sooner if visibly gray or airflow drops).',
      'Budget option: Build a verified Corsi-Rosenthal box using a modern thermally protected 20-inch box fan and four MERV-13 pleated furnace filters taped into a cube — independently tested to deliver high PM2.5 CADR at a fraction of commercial cost.',
      'Seal leaky exterior window frames with inexpensive adhesive EPDM foam weatherstripping and door sweeps to reduce smog infiltration.',
    ],
  },
];

const ALL_PROFILES: { id: FamilyProfile; label: string }[] = [
  { id: 'general', label: 'General Households' },
  { id: 'children', label: 'Children' },
  { id: 'older_adults', label: 'Older Adults' },
  { id: 'respiratory_sensitive', label: 'Respiratory-Sensitive' },
];

export const IndoorAirView: React.FC<IndoorAirViewProps> = ({
  airQuality,
  profile,
  onChangeProfile,
}) => {
  const [roomLengthM, setRoomLengthM] = useState(5);
  const [roomWidthM, setRoomWidthM] = useState(4);
  const [ceilingM, setCeilingM] = useState(2.6);
  const [severeSmogMode, setSevereSmogMode] = useState(
    (airQuality?.current.usAqi ?? 0) > 150
  );

  const ventilation = useMemo(
    () => computeVentilationWindow(airQuality?.hourly || []),
    [airQuality?.hourly]
  );

  const hepaSizing = useMemo(
    () => calculateHepaSizing(roomLengthM, roomWidthM, ceilingM, severeSmogMode),
    [roomLengthM, roomWidthM, ceilingM, severeSmogMode]
  );

  const activeGuidance = useMemo(
    () => getFamilySafetyGuidance(profile, airQuality?.current.usAqi ?? null),
    [profile, airQuality?.current.usAqi]
  );

  return (
    <div className="space-y-6">
      {/* Live Ventilation Window Banner */}
      <section
        aria-labelledby="ventilation-heading"
        className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Outdoor-Condition Driven Ventilation Advisor ·{' '}
              {airQuality?.location.name || 'Selected City'}
            </p>
            <h2
              id="ventilation-heading"
              className="text-xl font-bold text-zinc-900 dark:text-zinc-50"
            >
              {ventilation.headline}
            </h2>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-right dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Recommended Window
            </p>
            <p className="font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {ventilation.bestWindowLabel}
            </p>
          </div>
        </div>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          {ventilation.explanation}
        </p>
      </section>

      {/* Interactive HEPA CADR Room Sizing Calculator */}
      <section
        aria-labelledby="hepa-calculator-heading"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Fan className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <h3
              id="hepa-calculator-heading"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              HEPA Air Purifier CADR Sizing Calculator
            </h3>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Size a true HEPA (H13/H14) purifier or DIY MERV-13 filter box to achieve 4.8–6.0 Air Changes per Hour (ACH).
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="room-length"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Room length (m)
              </label>
              <input
                id="room-length"
                type="number"
                min={1}
                max={50}
                step={0.5}
                value={roomLengthM}
                onChange={(e) => setRoomLengthM(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="room-width"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Room width (m)
              </label>
              <input
                id="room-width"
                type="number"
                min={1}
                max={50}
                step={0.5}
                value={roomWidthM}
                onChange={(e) => setRoomWidthM(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="room-ceiling"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Ceiling height (m)
              </label>
              <input
                id="room-ceiling"
                type="number"
                min={2}
                max={8}
                step={0.1}
                value={ceilingM}
                onChange={(e) => setCeilingM(Number(e.target.value) || 2.4)}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2.5">
            <input
              id="severe-smog-sizing"
              type="checkbox"
              checked={severeSmogMode}
              onChange={(e) => setSevereSmogMode(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-600"
            />
            <label
              htmlFor="severe-smog-sizing"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Severe winter smog sizing (6.0 ACH instead of standard 4.8 ACH)
            </label>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-5">
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Minimum Recommended Smoke/PM2.5 CADR
            </p>
            <div className="mt-2 flex items-baseline gap-4">
              <span className="font-mono text-4xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
                {hepaSizing.recommendedCadrM3h}
              </span>
              <span className="font-mono text-sm text-zinc-600 dark:text-zinc-400">
                m³/h ({hepaSizing.recommendedCadrCfm} CFM)
              </span>
            </div>
            <p className="mt-2 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              Volume: {hepaSizing.roomVolumeM3} m³ · Target: {hepaSizing.achTarget} ACH
            </p>
          </div>
          <p className="mt-4 border-t border-zinc-100 pt-3 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            {hepaSizing.notes}
          </p>
        </div>
      </section>

      {/* Scientific Evidence Note: Houseplants vs Mechanical Filtration */}
      <section
        aria-label="Evidence note on indoor filtration"
        className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
        <div>
          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
            Scientific Note: Why Houseplants Are Not a Substitute for HEPA Filtration
          </p>
          <p className="mt-1">
            Peer-reviewed indoor air engineering studies (including analyses of clean air delivery rates in real homes) show that potted houseplants remove indoor VOCs and PM2.5 orders of magnitude too slowly to protect occupants during urban smog episodes—requiring hundreds to thousands of plants per room to match a single mechanical HEPA purifier. Enjoy plants for comfort, but always rely on source control, timed ventilation, and true HEPA or MERV-13 mechanical filtration for particle removal.
          </p>
        </div>
      </section>

      {/* Indoor Guidance Modules */}
      <section aria-labelledby="indoor-protocols-heading" className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <h3 id="indoor-protocols-heading" className="sr-only">
          Household indoor air quality practices
        </h3>
        {HOUSEHOLD_GUIDES.map((guide) => {
          const Icon = guide.icon;
          return (
            <div
              key={guide.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {guide.title}
                </h4>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {guide.summary}
              </p>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                {guide.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {/* Module 6: Family Safety Mode Detailed Selector */}
      <section
        aria-labelledby="family-safety-heading"
        className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4 dark:border-zinc-800">
          <div>
            <h3
              id="family-safety-heading"
              className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100"
            >
              <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Family Safety Mode — Tailored Exposure Guidance
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Current US AQI reference: {airQuality?.current.usAqi ?? 'Unavailable'} · Select a household group to view tailored protective steps
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Family profile group">
            {ALL_PROFILES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeProfile(item.id)}
                aria-pressed={profile === item.id}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  profile === item.id
                    ? 'bg-teal-700 text-white dark:bg-teal-600'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {activeGuidance.title}
            </h4>
            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              Precautionary outdoor adjustment threshold: US AQI &gt;{' '}
              {activeGuidance.outdoorThresholdUsAqi}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {activeGuidance.sensitivityNote}
          </p>
          <ul className="space-y-2 text-sm text-zinc-800 dark:text-zinc-200">
            {activeGuidance.keyActions.map((act, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                  0{idx + 1}.
                </span>
                <span>{act}</span>
              </li>
            ))}
          </ul>
          <p className="pt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {activeGuidance.disclaimer}
          </p>
        </div>
      </section>
    </div>
  );
};
