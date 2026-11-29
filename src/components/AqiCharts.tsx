import React, { useMemo, useState } from 'react';
import type { ChartOptions } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { Table } from 'lucide-react';
import './chartSetup.ts';
import type {
  AqiStandard,
  DailyAirForecast,
  HourlyAirPoint,
} from '../shared/types.ts';

interface HourlyTrendChartProps {
  hourly: HourlyAirPoint[];
  standard: AqiStandard;
  isDark: boolean;
  lowBandwidth: boolean;
}

export const HourlyTrendChart: React.FC<HourlyTrendChartProps> = ({
  hourly,
  standard,
  isDark,
  lowBandwidth,
}) => {
  const [showTable, setShowTable] = useState(false);
  const [horizon, setHorizon] = useState<24 | 48>(48);

  const slice = useMemo(() => hourly.slice(0, horizon), [hourly, horizon]);

  const aqiValues = useMemo(
    () =>
      slice.map((pt) =>
        standard === 'european_eaqi' ? pt.europeanAqi : pt.usAqi
      ),
    [slice, standard]
  );

  const summaryText = useMemo(() => {
    const validPm = slice.map((p) => p.pm2_5).filter((v): v is number => v !== null);
    const validAqi = aqiValues.filter((v): v is number => v !== null);
    if (validPm.length === 0 && validAqi.length === 0) {
      return 'Hourly forecast readings are currently unavailable.';
    }
    const maxAqi = validAqi.length > 0 ? Math.max(...validAqi) : 'N/A';
    const minAqi = validAqi.length > 0 ? Math.min(...validAqi) : 'N/A';
    const maxPm = validPm.length > 0 ? Math.max(...validPm) : 'N/A';
    return `Over the next ${horizon} hours, ${
      standard === 'european_eaqi' ? 'European AQI' : 'US EPA AQI'
    } ranges from ${minAqi} to ${maxAqi}, with peak PM2.5 reaching ${maxPm} micrograms per cubic meter.`;
  }, [slice, aqiValues, horizon, standard]);

  const chartData = useMemo(
    () => ({
      labels: slice.map((pt) => {
        const day = pt.time.slice(5, 10);
        const hr = pt.time.slice(11, 16);
        return hr === '00:00' ? `${day} ${hr}` : hr;
      }),
      datasets: [
        {
          label: standard === 'european_eaqi' ? 'European AQI' : 'US EPA AQI',
          data: aqiValues,
          borderColor: isDark ? '#2dd4bf' : '#0d9488',
          backgroundColor: isDark
            ? 'rgba(45, 212, 191, 0.12)'
            : 'rgba(13, 148, 136, 0.10)',
          fill: true,
          tension: 0.3,
          pointRadius: lowBandwidth ? 0 : 2,
          pointHoverRadius: 5,
          borderWidth: 2,
          spanGaps: true,
        },
        {
          label: 'PM2.5 (µg/m³)',
          data: slice.map((pt) => pt.pm2_5),
          borderColor: isDark ? '#34d399' : '#059669',
          backgroundColor: 'transparent',
          borderDash: [5, 4],
          tension: 0.3,
          pointRadius: 0,
          pointHoverRadius: 4,
          borderWidth: 2,
          spanGaps: true,
        },
      ],
    }),
    [slice, aqiValues, standard, isDark, lowBandwidth]
  );

  const options: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: lowBandwidth ? false : { duration: 250 },
      interaction: { mode: 'index', intersect: false },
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
        tooltip: {
          backgroundColor: isDark ? '#18181b' : '#ffffff',
          titleColor: isDark ? '#f4f4f5' : '#18181b',
          bodyColor: isDark ? '#d4d4d8' : '#3f3f46',
          borderColor: isDark ? '#27272a' : '#e4e4e7',
          borderWidth: 1,
          padding: 10,
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: isDark ? '#a1a1aa' : '#52525b',
            maxTicksLimit: 10,
            font: { family: 'JetBrains Mono, monospace', size: 11 },
          },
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

  return (
    <section
      aria-labelledby="hourly-trend-heading"
      className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3
            id="hourly-trend-heading"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
          >
            Hourly Pollution Trend &amp; Forecast
          </h3>
          <p id="hourly-trend-desc" className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {summaryText}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800"
            role="group"
            aria-label="Forecast horizon"
          >
            {([24, 48] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                aria-pressed={horizon === h}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  horizon === h
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            aria-expanded={showTable}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Table className="h-3.5 w-3.5" aria-hidden="true" />
            {showTable ? 'Hide table' : 'Data table'}
          </button>
        </div>
      </div>

      {slice.length === 0 ? (
        <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          Hourly forecast data is unavailable for this location.
        </div>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label={summaryText}
          aria-describedby="hourly-trend-desc"
        >
          <Line data={chartData} options={options} />
        </div>
      )}

      {showTable && slice.length > 0 && (
        <div className="mt-4 max-h-60 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Hourly air quality forecast readings
            </caption>
            <thead className="sticky top-0 bg-zinc-50 text-zinc-600 dark:bg-zinc-800/90 dark:text-zinc-300">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Timestamp</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">US AQI</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">EAQI</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">PM2.5 (µg/m³)</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">PM10 (µg/m³)</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">NO₂ (µg/m³)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-mono tabular-nums dark:divide-zinc-800">
              {slice.map((row) => (
                <tr key={row.time} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <td className="px-3 py-1.5 text-zinc-700 dark:text-zinc-300">
                    {row.time.replace('T', ' ')}
                  </td>
                  <td className="px-3 py-1.5 text-right">{row.usAqi ?? '—'}</td>
                  <td className="px-3 py-1.5 text-right">{row.europeanAqi ?? '—'}</td>
                  <td className="px-3 py-1.5 text-right">{row.pm2_5 ?? '—'}</td>
                  <td className="px-3 py-1.5 text-right">{row.pm10 ?? '—'}</td>
                  <td className="px-3 py-1.5 text-right">{row.no2 ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

interface DailyForecastChartProps {
  daily: DailyAirForecast[];
  isDark: boolean;
  lowBandwidth: boolean;
}

export const DailyForecastChart: React.FC<DailyForecastChartProps> = ({
  daily,
  isDark,
  lowBandwidth,
}) => {
  const [showTable, setShowTable] = useState(false);

  const summaryText = useMemo(() => {
    if (daily.length === 0) return 'Multi-day forecast unavailable.';
    const peak = Math.max(...daily.map((d) => d.maxUsAqi ?? 0));
    return `5-day forecast showing daily peak US AQI up to ${peak} and average PM2.5 across ${daily.length} days.`;
  }, [daily]);

  const chartData = useMemo(
    () => ({
      labels: daily.map((d) => {
        const dt = new Date(`${d.date}T12:00:00Z`);
        return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      }),
      datasets: [
        {
          label: 'Peak US AQI',
          data: daily.map((d) => d.maxUsAqi),
          backgroundColor: isDark ? '#14b8a6' : '#0f766e',
          borderRadius: 6,
          barPercentage: 0.6,
        },
        {
          label: 'Avg PM2.5 (µg/m³)',
          data: daily.map((d) => d.avgPm2_5),
          backgroundColor: isDark ? '#34d399' : '#10b981',
          borderRadius: 6,
          barPercentage: 0.6,
        },
      ],
    }),
    [daily, isDark]
  );

  const options: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: lowBandwidth ? false : { duration: 250 },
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
          ticks: {
            color: isDark ? '#a1a1aa' : '#52525b',
            font: { family: 'DM Sans, sans-serif', size: 11 },
          },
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

  return (
    <section
      aria-labelledby="daily-forecast-heading"
      className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3
            id="daily-forecast-heading"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
          >
            5-Day Air Quality Outlook
          </h3>
          <p id="daily-forecast-desc" className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Daily peak US AQI alongside 24-hour average PM2.5 concentration
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          aria-expanded={showTable}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <Table className="h-3.5 w-3.5" aria-hidden="true" />
          {showTable ? 'Hide table' : 'Data table'}
        </button>
      </div>

      {daily.length === 0 ? (
        <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          Daily outlook data is unavailable for this location.
        </div>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label={summaryText}
          aria-describedby="daily-forecast-desc"
        >
          <Bar data={chartData} options={options} />
        </div>
      )}

      {showTable && daily.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">5-day daily air quality forecast summary</caption>
            <thead className="bg-zinc-50 text-zinc-600 dark:bg-zinc-800/90 dark:text-zinc-300">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Date</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Min / Max US AQI</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Avg PM2.5</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Peak PM2.5</th>
                <th scope="col" className="px-3 py-2 font-medium">Dominant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-mono tabular-nums dark:divide-zinc-800">
              {daily.map((d) => (
                <tr key={d.date}>
                  <td className="px-3 py-1.5">{d.date}</td>
                  <td className="px-3 py-1.5 text-right">
                    {d.minUsAqi ?? '—'} – {d.maxUsAqi ?? '—'}
                  </td>
                  <td className="px-3 py-1.5 text-right">{d.avgPm2_5 ?? '—'} µg/m³</td>
                  <td className="px-3 py-1.5 text-right">{d.maxPm2_5 ?? '—'} µg/m³</td>
                  <td className="px-3 py-1.5 font-sans">{d.dominantPollutant}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
