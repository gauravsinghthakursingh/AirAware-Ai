import React, { useMemo, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import '../components/chartSetup.ts';
import {
  BookmarkPlus,
  Check,
  Info,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import {
  calculateEnvironmentalImpact,
  DEFAULT_IMPACT_INPUT,
} from '../shared/impactCalculator.ts';
import type { ImpactSimulationInput, UnitSystem } from '../shared/types.ts';

interface ImpactSimulatorViewProps {
  unitSystem: UnitSystem;
  isDark: boolean;
  lowBandwidth: boolean;
}

export const ImpactSimulatorView: React.FC<ImpactSimulatorViewProps> = ({
  unitSystem,
  isDark,
  lowBandwidth,
}) => {
  const [input, setInput] = useState<ImpactSimulationInput>(DEFAULT_IMPACT_INPUT);
  const [logging, setLogging] = useState(false);
  const [loggedSuccess, setLoggedSuccess] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const result = useMemo(() => calculateEnvironmentalImpact(input), [input]);

  const updateField = <K extends keyof ImpactSimulationInput>(
    key: K,
    value: ImpactSimulationInput[K]
  ) => {
    setLoggedSuccess(false);
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  const formatDist = (km: number) => {
    if (unitSystem === 'imperial') {
      return `${Math.round(km * 0.621371 * 10) / 10} mi`;
    }
    return `${km} km`;
  };

  const formatFuel = (liters: number) => {
    if (unitSystem === 'imperial') {
      return `${Math.round(liters * 0.264172 * 100) / 100} gal`;
    }
    return `${liters} L`;
  };

  const chartData = useMemo(
    () => ({
      labels: result.breakdown.map((b) => b.label),
      datasets: [
        {
          label: 'Monthly CO₂e Avoided (kg)',
          data: result.breakdown.map((b) => b.monthlyCo2Kg),
          backgroundColor: isDark ? '#14b8a6' : '#0f766e',
          borderRadius: 5,
        },
        {
          label: 'Weekly CO₂e Avoided (kg)',
          data: result.breakdown.map((b) => b.weeklyCo2Kg),
          backgroundColor: isDark ? '#34d399' : '#10b981',
          borderRadius: 5,
        },
      ],
    }),
    [result.breakdown, isDark]
  );

  const chartOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: lowBandwidth ? false : { duration: 200 },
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
          beginAtZero: true,
          grid: {
            color: isDark ? 'rgba(63, 63, 70, 0.45)' : 'rgba(228, 228, 231, 0.8)',
          },
          ticks: {
            color: isDark ? '#a1a1aa' : '#52525b',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
          },
        },
        y: {
          grid: { display: false },
          ticks: {
            color: isDark ? '#d4d4d8' : '#27272a',
            font: { family: 'DM Sans, sans-serif', size: 11 },
          },
        },
      },
    }),
    [isDark, lowBandwidth]
  );

  const handleLogToReport = async () => {
    setLogging(true);
    setLogError(null);
    try {
      await apiClient.logSimulation(input);
      setLoggedSuccess(true);
    } catch (err) {
      setLogError(err instanceof Error ? err.message : 'Unable to save simulation.');
    } finally {
      setLogging(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Top-Line KPI Strip */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
              What-If Environmental Impact Simulator
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Model weekly household and commuting shifts with transparent mathematical formulas, documented emission factors, and explicit scientific boundaries.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setInput(DEFAULT_IMPACT_INPUT);
                setLoggedSuccess(false);
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset defaults
            </button>
            <button
              type="button"
              onClick={handleLogToReport}
              disabled={logging || loggedSuccess}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-70 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {loggedSuccess ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Logged to Reports
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Commit to Reports
                </>
              )}
            </button>
          </div>
        </div>

        {logError && (
          <p role="alert" className="mt-3 text-xs text-rose-700 dark:text-rose-400">
            {logError}
          </p>
        )}

        {/* 4-Column Calculated Impact KPI Strip */}
        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-zinc-100 pt-5 sm:grid-cols-2 xl:grid-cols-4 dark:border-zinc-800">
          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Weekly CO₂e Avoided
            </dt>
            <dd className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {result.weekly.co2AvoidedKg} kg
            </dd>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              Annualized: {result.annualizedCo2AvoidedKg} kg/yr
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Monthly CO₂e Avoided
            </dt>
            <dd className="mt-1 font-mono text-2xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
              {result.monthly.co2AvoidedKg} kg
            </dd>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Based on 4.333 weeks/month
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Solo Car Distance Avoided
            </dt>
            <dd className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
              {formatDist(result.monthly.distanceAvoidedKm)}
            </dd>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              Weekly: {formatDist(result.weekly.distanceAvoidedKm)}
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Estimated Monthly Fuel Saved
            </dt>
            <dd className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
              {formatFuel(result.monthly.fuelSavedLiters)}
            </dd>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">
              ~${result.monthly.fuelCostSavedUsd.toFixed(2)} / month
            </p>
          </div>
        </dl>
      </section>

      {/* Mandatory Scientific Distinction Notice */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs leading-relaxed text-zinc-800 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-zinc-200"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
        <p>{result.scientificDistinctionNote}</p>
      </div>

      {/* Main Split: Interactive Controls + Live Breakdown Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="simulator-controls-heading"
          className="space-y-5 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-6"
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <h3
              id="simulator-controls-heading"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Weekly Scenario Parameters
            </h3>
          </div>

          <div className="space-y-4">
            {/* Slider 1 */}
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sim-transit" className="font-medium text-zinc-800 dark:text-zinc-200">
                  Car trips shifted to public transit
                </label>
                <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {input.carToTransitKmPerWeek} km / week
                </span>
              </div>
              <input
                id="sim-transit"
                type="range"
                min={0}
                max={300}
                step={5}
                value={input.carToTransitKmPerWeek}
                aria-valuetext={`${input.carToTransitKmPerWeek} kilometers per week`}
                onChange={(e) =>
                  updateField('carToTransitKmPerWeek', Number(e.target.value))
                }
                className="mt-1.5 w-full accent-teal-600"
              />
            </div>

            {/* Slider 2 + Passengers */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sim-carpool" className="font-medium text-zinc-800 dark:text-zinc-200">
                    Carpooling distance
                  </label>
                  <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                    {input.carpoolKmPerWeek} km / week
                  </span>
                </div>
                <input
                  id="sim-carpool"
                  type="range"
                  min={0}
                  max={300}
                  step={5}
                  value={input.carpoolKmPerWeek}
                  aria-valuetext={`${input.carpoolKmPerWeek} kilometers per week`}
                  onChange={(e) =>
                    updateField('carpoolKmPerWeek', Number(e.target.value))
                  }
                  className="mt-1.5 w-full accent-teal-600"
                />
              </div>
              <div>
                <label
                  htmlFor="sim-riders"
                  className="block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                >
                  Total riders
                </label>
                <select
                  id="sim-riders"
                  value={input.carpoolPassengers}
                  onChange={(e) =>
                    updateField('carpoolPassengers', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} people
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Slider 3 */}
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sim-walk" className="font-medium text-zinc-800 dark:text-zinc-200">
                  Short car journeys replaced by walking/cycling
                </label>
                <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {input.walkCycleKmPerWeek} km / week
                </span>
              </div>
              <input
                id="sim-walk"
                type="range"
                min={0}
                max={100}
                step={1}
                value={input.walkCycleKmPerWeek}
                aria-valuetext={`${input.walkCycleKmPerWeek} kilometers per week`}
                onChange={(e) =>
                  updateField('walkCycleKmPerWeek', Number(e.target.value))
                }
                className="mt-1.5 w-full accent-teal-600"
              />
            </div>

            {/* Slider 4 */}
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sim-elec" className="font-medium text-zinc-800 dark:text-zinc-200">
                  Household electricity saved
                </label>
                <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {input.electricitySavedKwhPerWeek} kWh / week
                </span>
              </div>
              <input
                id="sim-elec"
                type="range"
                min={0}
                max={150}
                step={2}
                value={input.electricitySavedKwhPerWeek}
                aria-valuetext={`${input.electricitySavedKwhPerWeek} kilowatt-hours per week`}
                onChange={(e) =>
                  updateField('electricitySavedKwhPerWeek', Number(e.target.value))
                }
                className="mt-1.5 w-full accent-teal-600"
              />
            </div>

            {/* Slider 5 */}
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sim-heat" className="font-medium text-zinc-800 dark:text-zinc-200">
                  Winter heating energy reduced
                </label>
                <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {input.heatingSavedKwhPerWeek} kWh_th / week
                </span>
              </div>
              <input
                id="sim-heat"
                type="range"
                min={0}
                max={200}
                step={5}
                value={input.heatingSavedKwhPerWeek}
                aria-valuetext={`${input.heatingSavedKwhPerWeek} thermal kilowatt-hours per week`}
                onChange={(e) =>
                  updateField('heatingSavedKwhPerWeek', Number(e.target.value))
                }
                className="mt-1.5 w-full accent-teal-600"
              />
            </div>

            {/* Slider 6 */}
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sim-deliveries" className="font-medium text-zinc-800 dark:text-zinc-200">
                  Unnecessary parcel deliveries / discretionary purchases avoided
                </label>
                <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {input.deliveriesAvoidedPerWeek} items / week
                </span>
              </div>
              <input
                id="sim-deliveries"
                type="range"
                min={0}
                max={20}
                step={1}
                value={input.deliveriesAvoidedPerWeek}
                aria-valuetext={`${input.deliveriesAvoidedPerWeek} avoided deliveries per week`}
                onChange={(e) =>
                  updateField('deliveriesAvoidedPerWeek', Number(e.target.value))
                }
                className="mt-1.5 w-full accent-teal-600"
              />
            </div>

            {/* Configurable Regional Factors */}
            <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-2 dark:border-zinc-800">
              <div>
                <label
                  htmlFor="sim-fuel-price"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Local fuel price (USD / Liter)
                </label>
                <input
                  id="sim-fuel-price"
                  type="number"
                  min={0}
                  max={10}
                  step={0.05}
                  value={input.fuelPricePerLiterUsd}
                  onChange={(e) =>
                    updateField('fuelPricePerLiterUsd', Number(e.target.value) || 0)
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div>
                <label
                  htmlFor="sim-grid-factor"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Grid carbon factor (kg CO₂e / kWh)
                </label>
                <input
                  id="sim-grid-factor"
                  type="number"
                  min={0.05}
                  max={1.2}
                  step={0.01}
                  value={input.gridEmissionFactorKgPerKwh}
                  onChange={(e) =>
                    updateField(
                      'gridEmissionFactorKgPerKwh',
                      Number(e.target.value) || 0.417
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="simulator-chart-heading"
          className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-6"
        >
          <div>
            <h3
              id="simulator-chart-heading"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Estimated CO₂e Savings by Category
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Weekly vs Monthly (×4.333) greenhouse gas emissions avoided
            </p>
          </div>

          <div
            className="my-4 h-72 w-full"
            role="img"
            aria-label={`Horizontal bar chart showing ${result.monthly.co2AvoidedKg} kilograms monthly CO2e avoided across 6 categories.`}
          >
            <Bar data={chartData} options={chartOptions} />
          </div>

          <div className="border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <p className="font-semibold text-zinc-800 dark:text-zinc-200">
              Key Model Assumptions
            </p>
            <ul className="mt-1 space-y-1">
              {result.assumptions.map((a, idx) => (
                <li key={idx}>• {a}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Transparent Mathematical Formula & Emission Factor Table */}
      <section
        aria-labelledby="formula-table-heading"
        className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h3
          id="formula-table-heading"
          className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
        >
          Transparent Mathematical Formulas &amp; Emission Factors
        </h3>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Every number in the simulator is directly auditable with explicit units and baseline references (EPA / DEFRA / IEA averages).
        </p>

        <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Mathematical formulas and emission factors used in the impact simulator
            </caption>
            <thead className="bg-zinc-50 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Category</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Formula Applied</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Emission Factor</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Weekly (kg)</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Monthly (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {result.breakdown.map((row) => (
                <tr key={row.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {row.label}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                    {row.formula}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                    {row.emissionFactor}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    {row.weeklyCo2Kg.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                    {row.monthlyCo2Kg.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
