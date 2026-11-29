import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  Loader2,
  Plus,
} from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import type {
  AirQualityPayload,
  DailyRoutinePlan,
  FamilyProfile,
  RoutineBlock,
} from '../shared/types.ts';

interface DailyPlannerViewProps {
  airQuality: AirQualityPayload | null;
  profile: FamilyProfile;
  onChangeProfile: (p: FamilyProfile) => void;
}

const COMMUTE_MODES = [
  { value: 'mixed', label: 'Mixed Commute' },
  { value: 'car', label: 'Car Driver' },
  { value: 'public_transit', label: 'Public Transit' },
  { value: 'walk_cycle', label: 'Walk / Cycle' },
  { value: 'remote', label: 'Work / Study from Home' },
] as const;

const PROFILE_LABELS: Record<FamilyProfile, string> = {
  general: 'General Household',
  children: 'Children',
  older_adults: 'Older Adults',
  respiratory_sensitive: 'Respiratory-Sensitive',
};

export const DailyPlannerView: React.FC<DailyPlannerViewProps> = ({
  airQuality,
  profile,
  onChangeProfile,
}) => {
  const [commuteMode, setCommuteMode] =
    useState<(typeof COMMUTE_MODES)[number]['value']>('mixed');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<DailyRoutinePlan | null>(null);
  const [savedBlocks, setSavedBlocks] = useState<Record<string, boolean>>({});

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.generateRoutine(profile, commuteMode, airQuality);
      setPlan(result);
      setSavedBlocks({});
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate AI daily routine. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBlockToTracker = async (block: RoutineBlock) => {
    const category =
      block.period === 'commute'
        ? 'commute'
        : block.period === 'household'
        ? 'energy'
        : 'indoor_air';
    try {
      await apiClient.createAction({
        title: `${block.title} (${block.timeWindow})`,
        category,
        estimatedCo2Kg: category === 'commute' ? 2.2 : category === 'energy' ? 1.4 : 0,
        notes: block.steps[0] || block.expectedBenefit,
      });
      setSavedBlocks((prev) => ({ ...prev, [block.period]: true }));
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not save action to tracker: ${err.message}`
          : 'Could not save action to tracker. Please try again.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
              AI Daily Routine Planner
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Generate a personalized morning, afternoon, evening, commuting, household, and outdoor adjustment schedule grounded in {airQuality?.location.name || 'your location'}&apos;s 24-hour pollution forecast.
            </p>
          </div>
          <div className="text-right font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            <p>{airQuality?.location.name || 'No location selected'}</p>
            <p>Current US AQI: {airQuality?.current.usAqi ?? 'Unavailable'}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Household Profile
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PROFILE_LABELS) as FamilyProfile[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeProfile(key)}
                  aria-pressed={profile === key}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    profile === key
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {PROFILE_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Primary Daily Commute
            </p>
            <div className="flex flex-wrap gap-1.5">
              {COMMUTE_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setCommuteMode(m.value)}
                  aria-pressed={commuteMode === m.value}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    commuteMode === m.value
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Building personalized routine...
              </>
            ) : (
              <>
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                Generate Today&apos;s Routine
              </>
            )}
          </button>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Uses live 24-hour forecast context via server-side Gemini AI
          </span>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!plan && !loading && !error && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            No routine generated yet for {airQuality?.location.name || 'this location'}.
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Choose your household profile and commute mode above, then select &ldquo;Generate Today&apos;s Routine&rdquo; to create a prioritized 6-part plan.
          </p>
        </div>
      )}

      {plan && (
        <div className="space-y-5" aria-live="polite">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                Daily Routine Overview — {plan.locationName}
              </h3>
              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                {plan.model} · {plan.cached ? 'Cached' : 'Fresh plan'}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {plan.overview}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {plan.blocks.map((block) => (
              <article
                key={block.period}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        {block.timeWindow} · Priority:{' '}
                        <span className="font-semibold capitalize text-teal-700 dark:text-teal-400">
                          {block.priority}
                        </span>
                      </p>
                      <h4 className="mt-0.5 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {block.title}
                      </h4>
                    </div>

                    <button
                      type="button"
                      disabled={savedBlocks[block.period]}
                      onClick={() => handleSaveBlockToTracker(block)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:border-emerald-300 disabled:text-emerald-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:disabled:border-emerald-800 dark:disabled:text-emerald-400"
                    >
                      {savedBlocks[block.period] ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Saved
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Track action
                        </>
                      )}
                    </button>
                  </div>

                  <ol className="mt-3 space-y-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {block.steps.map((step, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="font-mono text-zinc-400">{i + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                      Why it matters:
                    </strong>{' '}
                    {block.whyItMatters}
                  </p>
                  <p className="text-emerald-800 dark:text-emerald-400">
                    <strong className="font-semibold">Expected benefit:</strong>{' '}
                    {block.expectedBenefit}
                  </p>
                </div>
              </article>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Assumptions
                </p>
                <ul className="mt-1 space-y-1">
                  {plan.assumptions.map((a, i) => (
                    <li key={i}>• {a}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Uncertainties
                </p>
                <ul className="mt-1 space-y-1">
                  {plan.uncertainties.map((u, i) => (
                    <li key={i}>• {u}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              {plan.disclaimer}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
