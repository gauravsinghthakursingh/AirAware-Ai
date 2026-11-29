import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Info,
  Loader2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import type {
  AirQualityPayload,
  FamilyProfile,
  GeminiAssistantResponse,
} from '../shared/types.ts';

interface AssistantViewProps {
  airQuality: AirQualityPayload | null;
  profile: FamilyProfile;
  onChangeProfile: (p: FamilyProfile) => void;
}

const EXAMPLE_QUESTIONS = [
  'Is morning walking advisable today?',
  'How can I protect my family during severe smog?',
  'How can I improve indoor air quality?',
  'Which commute alternative has lower emissions?',
  'How can my community reduce pollution?',
];

const PROFILE_LABELS: Record<FamilyProfile, string> = {
  general: 'General Household',
  children: 'Children',
  older_adults: 'Older Adults',
  respiratory_sensitive: 'Respiratory-Sensitive',
};

export const AssistantView: React.FC<AssistantViewProps> = ({
  airQuality,
  profile,
  onChangeProfile,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<GeminiAssistantResponse | null>(null);
  const [lastAsked, setLastAsked] = useState<string>('');

  const handleSubmit = async (qText?: string) => {
    const prompt = (qText ?? question).trim();
    if (prompt.length < 3) {
      setError('Please enter a question of at least 3 characters.');
      return;
    }

    setLoading(true);
    setError(null);
    setLastAsked(prompt);
    try {
      const data = await apiClient.askAssistant(prompt, profile, airQuality);
      setResponse(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach Gemini AI assistant. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
              AirAware Gemini Assistant
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Ask natural-language questions grounded in your current location&apos;s live air quality and weather context. Recommendations separate measured sensor data from AI reasoning and state explicit assumptions and uncertainties.
            </p>
          </div>

          <div className="text-right text-xs text-zinc-500 dark:text-zinc-400">
            <p className="font-medium text-zinc-800 dark:text-zinc-200">
              Context: {airQuality?.location.name || 'No location loaded'}
            </p>
            <p className="font-mono tabular-nums">
              US AQI {airQuality?.current.usAqi ?? 'N/A'} · PM2.5{' '}
              {airQuality?.current.pollutants.find((p) => p.key === 'pm2_5')?.value ?? 'N/A'} µg/m³
            </p>
          </div>
        </div>

        {/* Household Profile Selector */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Tailor advice for:
          </span>
          {(Object.keys(PROFILE_LABELS) as FamilyProfile[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onChangeProfile(key)}
              aria-pressed={profile === key}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                profile === key
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {PROFILE_LABELS[key]}
            </button>
          ))}
        </div>

        {/* Question Form */}
        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
        >
          <label
            htmlFor="ai-question-input"
            className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
          >
            Your air quality or smog protection question
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="ai-question-input"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={600}
              placeholder="e.g., Is morning walking advisable today for older adults?"
              className="flex-1 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Get Guidance
                </>
              )}
            </button>
          </div>
        </form>

        {/* Example Prompts */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Example questions:
          </p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(q);
                  handleSubmit(q);
                }}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-left text-xs text-zinc-700 transition-colors hover:border-teal-500 hover:bg-teal-50/50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-teal-600 dark:hover:bg-teal-950/30"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Unable to generate AI guidance</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Structured AI Response Display */}
      {response && (
        <article
          aria-live="polite"
          className="space-y-6 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 pb-4 dark:border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                AI-Generated Analysis (Separate from Sensor Readings) · Profile:{' '}
                {PROFILE_LABELS[profile]}
              </p>
              <h3 className="mt-1 text-lg font-bold text-zinc-900 dark:text-zinc-50">
                &ldquo;{lastAsked}&rdquo;
              </h3>
            </div>
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {response.model} · {response.cached ? 'Cached response' : 'Live reasoning'}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
              {response.summary}
            </p>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                Current risk context:
              </strong>{' '}
              {response.riskContext}
            </p>
          </div>

          {/* Prioritized Recommendations */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Personalized Action Recommendations
            </h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {response.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h5 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {idx + 1}. {rec.title}
                    </h5>
                    <span className="shrink-0 font-mono text-xs font-medium capitalize text-teal-700 dark:text-teal-400">
                      {rec.priority} priority
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                    <strong className="font-semibold">Action:</strong> {rec.action}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    <strong className="font-semibold text-zinc-700 dark:text-zinc-300">
                      Why it matters:
                    </strong>{' '}
                    {rec.whyItMatters}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-400">
                    <strong className="font-semibold">Expected impact:</strong>{' '}
                    {rec.expectedImpact}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Indoor Guidance */}
          {response.indoorGuidance.length > 0 && (
            <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                Indoor Air Actions
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                {response.indoorGuidance.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Transparency: Assumptions & Uncertainties */}
          <div className="grid grid-cols-1 gap-4 border-t border-zinc-100 pt-4 md:grid-cols-2 dark:border-zinc-800">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Info className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                Key Assumptions
              </h4>
              <ul className="mt-1.5 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                {response.assumptions.map((a, i) => (
                  <li key={i}>• {a}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <HelpCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Data Gaps &amp; Uncertainties
              </h4>
              <ul className="mt-1.5 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                {response.uncertainties.map((u, i) => (
                  <li key={i}>• {u}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Attribution & Disclaimer */}
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <p className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Disclaimer:
                </strong>{' '}
                {response.disclaimer}
              </span>
            </p>
            <p className="mt-1.5 pl-6 text-[11px] text-zinc-500">
              Data attribution: {response.dataAttribution}
            </p>
          </div>
        </article>
      )}
    </div>
  );
};
