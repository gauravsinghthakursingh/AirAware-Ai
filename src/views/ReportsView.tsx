import React, { useEffect, useMemo, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import '../components/chartSetup.ts';
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  Loader2,
  Plus,
  Square,
  Table,
  Trash2,
  Users,
} from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import type { DailyActionLog, ImpactReportSummary } from '../shared/types.ts';

interface ReportsViewProps {
  locationName: string;
  isDark: boolean;
  lowBandwidth: boolean;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  locationName,
  isDark,
  lowBandwidth,
}) => {
  const [report, setReport] = useState<ImpactReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add new action state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] =
    useState<DailyActionLog['category']>('commute');
  const [newCo2, setNewCo2] = useState('1.5');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showMonthlyTable, setShowMonthlyTable] = useState(false);

  const fetchReports = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getReports();
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleToggleAction = async (action: DailyActionLog) => {
    try {
      await apiClient.toggleAction(action.id, !action.completed);
      await fetchReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update action.');
    }
  };

  const handleDeleteAction = async (id: string) => {
    try {
      await apiClient.deleteAction(id);
      await fetchReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove action.');
    }
  };

  const handleCreateAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 3) return;
    setSubmitting(true);
    try {
      await apiClient.createAction({
        title: newTitle.trim(),
        category: newCategory,
        estimatedCo2Kg: Number(newCo2) || 0,
      });
      setNewTitle('');
      setNewCo2('1.5');
      await fetchReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add action.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleChallenge = async (id: string, currentlyJoined: boolean) => {
    try {
      await apiClient.updateChallenge(id, !currentlyJoined);
      await fetchReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update challenge.');
    }
  };

  const buildShareableMarkdown = () => {
    if (!report) return '';
    return [
      `# AirAware AI — Environmental Impact Report (${locationName})`,
      `Generated: ${new Date().toISOString()}`,
      '',
      `- Weekly Sustainability Score: ${report.weeklySustainabilityScore}/100`,
      `- Completed Daily Actions: ${report.totalCompletedActions}`,
      `- Monthly Estimated CO2e Avoided: ${report.totalEstimatedCo2SavedKg} kg CO2e`,
      '',
      '## Transparent Score Breakdown',
      ...report.scoreBreakdown.map(
        (b) => `- ${b.metric} (${b.weightPct}% weight): ${b.points}/${b.weightPct} pts (${b.achievedPct}%)`
      ),
      '',
      'Note: Estimated CO2e savings reflect greenhouse gas reductions and are not identical to local PM2.5 particulate reductions.',
    ].join('\n');
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildShareableMarkdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Clipboard access unavailable in this browser context.');
    }
  };

  const handleDownloadReport = () => {
    const content = buildShareableMarkdown();
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airaware-impact-report-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const monthlyChartData = useMemo(
    () => ({
      labels: (report?.monthlySeries || []).map((m) => m.weekLabel),
      datasets: [
        {
          label: 'Estimated CO₂e Saved (kg)',
          data: (report?.monthlySeries || []).map((m) => m.co2SavedKg),
          backgroundColor: isDark ? '#14b8a6' : '#0f766e',
          borderRadius: 6,
        },
        {
          label: 'Actions Completed',
          data: (report?.monthlySeries || []).map((m) => m.actionsCompleted),
          backgroundColor: isDark ? '#34d399' : '#10b981',
          borderRadius: 6,
        },
      ],
    }),
    [report, isDark]
  );

  const monthlyChartOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: lowBandwidth ? false : { duration: 220 },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            color: isDark ? '#d4d4d8' : '#3f3f46',
            boxWidth: 12,
            usePointStyle: true,
            font: { family: 'DM Sans, sans-serif', size: 12 },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: isDark ? '#a1a1aa' : '#52525b', font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: {
            color: isDark ? 'rgba(63, 63, 70, 0.45)' : 'rgba(228, 228, 231, 0.8)',
          },
          ticks: {
            color: isDark ? '#a1a1aa' : '#52525b',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
          },
        },
      },
    }),
    [isDark, lowBandwidth]
  );

  if (loading && !report) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <Loader2 className="h-6 w-6 animate-spin text-teal-600" aria-label="Loading impact reports" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Report Header & Export Controls */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
              Environmental Impact Reports &amp; Action Tracker
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Track daily smog-reduction actions, transparent weekly sustainability metrics, monthly progress, and community challenges.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Copied summary
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy shareable report
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadReport}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Markdown
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-rose-700 dark:text-rose-400">
            {error}
          </p>
        )}

        {/* Transparent Weekly Sustainability Score + Monthly Totals */}
        {report && (
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-zinc-100 pt-5 lg:grid-cols-12 dark:border-zinc-800">
            <div className="space-y-2 lg:col-span-4">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Weekly Sustainability Score (Transparent Weighted Formula)
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-5xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
                  {report.weeklySustainabilityScore}
                </span>
                <span className="font-mono text-sm text-zinc-500 dark:text-zinc-400">
                  / 100
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Completed actions:{' '}
                <strong className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {report.totalCompletedActions}
                </strong>{' '}
                · Monthly CO₂e avoided:{' '}
                <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {report.totalEstimatedCo2SavedKg} kg
                </strong>
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Storage mode:{' '}
                {report.storageMode === 'postgresql'
                  ? 'PostgreSQL database'
                  : 'Local server memory (configure DATABASE_URL for PostgreSQL)'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8">
              {report.scoreBreakdown.map((metric) => (
                <div
                  key={metric.metric}
                  className="rounded-lg bg-zinc-50 p-3.5 dark:bg-zinc-950"
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {metric.metric}
                    </span>
                    <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                      {metric.points} / {metric.weightPct} pts
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                      style={{ width: `${metric.achievedPct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {metric.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Split: Daily Action Tracker + Monthly Progress Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="action-tracker-heading"
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-7"
        >
          <h3
            id="action-tracker-heading"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
          >
            Daily Clean-Air Action Tracker
          </h3>

          <form onSubmit={handleCreateAction} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <label htmlFor="new-action-title" className="sr-only">
              New clean-air action description
            </label>
            <input
              id="new-action-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Add a custom daily action..."
              maxLength={160}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 sm:col-span-6 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <label htmlFor="new-action-category" className="sr-only">
              Action category
            </label>
            <select
              id="new-action-category"
              value={newCategory}
              onChange={(e) =>
                setNewCategory(e.target.value as DailyActionLog['category'])
              }
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-900 sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="commute">Commute</option>
              <option value="indoor_air">Indoor Air</option>
              <option value="energy">Energy</option>
              <option value="community">Community</option>
            </select>
            <label htmlFor="new-action-co2" className="sr-only">
              Estimated CO2e saved in kg
            </label>
            <input
              id="new-action-co2"
              type="number"
              min={0}
              max={250}
              step={0.1}
              value={newCo2}
              onChange={(e) => setNewCo2(e.target.value)}
              aria-label="Estimated kg CO2e saved"
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 font-mono text-xs tabular-nums text-zinc-900 sm:col-span-1 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={submitting || newTitle.trim().length < 3}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 sm:col-span-2 dark:bg-teal-600"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </button>
          </form>

          {report && report.actions.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No actions logged yet. Add your first daily clean-air habit above.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {(report?.actions || []).map((act) => (
                <li
                  key={act.id}
                  className="flex items-start justify-between gap-3 py-3"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleAction(act)}
                    aria-pressed={act.completed}
                    className="flex flex-1 items-start gap-2.5 text-left"
                  >
                    {act.completed ? (
                      <CheckSquare
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          act.completed
                            ? 'text-zinc-400 line-through dark:text-zinc-500'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {act.title}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        Category: {act.category.replace('_', ' ')} · Est.{' '}
                        <span className="font-mono tabular-nums">
                          {act.estimatedCo2Kg} kg CO₂e
                        </span>{' '}
                        · {act.loggedDate}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAction(act.id)}
                    aria-label={`Delete action: ${act.title}`}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="monthly-progress-heading"
          className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3
                id="monthly-progress-heading"
                className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
              >
                Monthly Progress &amp; Emission Savings
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Weekly estimated CO₂e avoided and completed clean-air actions
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMonthlyTable((v) => !v)}
              aria-expanded={showMonthlyTable}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Table className="h-3.5 w-3.5" aria-hidden="true" />
              {showMonthlyTable ? 'Hide table' : 'Data table'}
            </button>
          </div>
          <div
            className="mt-4 h-64 w-full"
            role="img"
            aria-label="Bar chart displaying weekly CO2e saved in kilograms and completed clean-air actions across four weeks"
          >
            <Bar data={monthlyChartData} options={monthlyChartOptions} />
          </div>
          {showMonthlyTable && report && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Weekly emission savings and completed actions</caption>
                <thead className="bg-zinc-50 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Period</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">CO₂e Saved (kg)</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 font-mono tabular-nums dark:divide-zinc-800">
                  {report.monthlySeries.map((row) => (
                    <tr key={row.weekLabel}>
                      <td className="px-3 py-1.5 font-sans">{row.weekLabel}</td>
                      <td className="px-3 py-1.5 text-right">{row.co2SavedKg}</td>
                      <td className="px-3 py-1.5 text-right">{row.actionsCompleted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Community Smog-Reduction Challenges */}
      <section
        aria-labelledby="community-challenges-heading"
        className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <h3
            id="community-challenges-heading"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
          >
            Community Pollution-Reduction Challenges
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(report?.challenges || []).map((chl) => {
            const pct = Math.min(
              100,
              Math.round((chl.progressDays / chl.durationDays) * 100)
            );
            return (
              <div
                key={chl.id}
                className="flex flex-col justify-between rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {chl.title}
                    </h4>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">
                      ~{chl.estimatedCo2KgPerParticipant} kg CO₂e
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {chl.description}
                  </p>
                  <p className="mt-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Target: {chl.targetAction}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      Progress: {chl.progressDays}/{chl.durationDays} days ({pct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleChallenge(chl.id, chl.joined)}
                      className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        chl.joined
                          ? 'border border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                          : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600'
                      }`}
                    >
                      {chl.joined ? 'Leave challenge' : 'Join challenge'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
