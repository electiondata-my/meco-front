import { clx } from "@lib/helpers";
import { METRICS_URL } from "@lib/metrics";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  TimeScale,
  Tooltip,
} from "chart.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import Breakdowns from "@tools/site-metrics/Breakdowns";
import MetricPanel, { ROW_COLORS, buildChartOptions } from "@tools/site-metrics/MetricPanel";
import MetricRow, { MOBILE_METRIC_GRID } from "@tools/site-metrics/MetricRow";
import { DATE_FROM, METRICS, PERIODS, type Period, type SiteMetricsRow } from "@tools/site-metrics/types";
import { dailyCallout, metricTotal, periodStart, yesterdayCallout } from "@tools/site-metrics/utils";

ChartJS.register(
  CategoryScale,
  LinearScale,
  TimeScale,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
  Filler,
);

type Props = { translations: Record<string, string>; locale: string };

function readDevicePixelRatio(): number {
  if (typeof window === "undefined") return 1;
  return Number((window.devicePixelRatio || 1).toFixed(2));
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={clx("size-4", spinning && "animate-spin")}
    >
      <path
        fillRule="evenodd"
        d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function PeriodPills({
  period,
  setPeriod,
  loading,
  fetchData,
  t,
}: {
  period: Period;
  setPeriod: (p: Period) => void;
  loading: boolean;
  fetchData: () => void;
  t: (key: string) => string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex rounded-lg border border-otl-gray-200 p-0.5">
        {PERIODS.map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={clx(
              "rounded-md px-3 py-1 text-body-sm font-medium transition",
              period === p
                ? "bg-bg-black-900 text-txt-white"
                : "text-txt-black-500 hover:text-txt-black-900",
            )}
          >
            {t(`period.${p}`)}
          </button>
        ))}
      </div>
      <button
        onClick={fetchData}
        disabled={loading}
        aria-label="Refresh"
        className="flex size-8 items-center justify-center rounded-lg border border-otl-gray-200 text-txt-black-500 transition hover:text-txt-black-900 disabled:opacity-40"
      >
        <RefreshIcon spinning={loading} />
      </button>
    </div>
  );
}

export default function SiteMetricsDashboard({ translations, locale }: Props) {
  const t = (key: string) => translations[key] ?? key;
  const [mounted, setMounted] = useState(false);
  const [period, setPeriod] = useState<Period>("30d");
  const [allRows, setAllRows] = useState<SiteMetricsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartPixelRatio, setChartPixelRatio] = useState(1);

  useEffect(() => {
    import("chartjs-adapter-luxon");
    setMounted(true);
  }, []);

  useEffect(() => {
    let frame = 0;

    const syncPixelRatio = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setChartPixelRatio(readDevicePixelRatio());
      });
    };

    syncPixelRatio();
    window.addEventListener("resize", syncPixelRatio);
    window.visualViewport?.addEventListener("resize", syncPixelRatio);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", syncPixelRatio);
      window.visualViewport?.removeEventListener("resize", syncPixelRatio);
    };
  }, []);

  const fetchData = useCallback(() => {
    const url = `${METRICS_URL}/site-metrics?from=${DATE_FROM}`;

    setLoading(true);
    setError(null);

    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load site metrics");
        return r.json();
      })
      .then((json) => setAllRows(json?.data ?? []))
      .catch((e) => {
        setAllRows([]);
        setError(e instanceof Error ? e.message : "Failed to load site metrics");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const cutoff = useMemo(() => periodStart(period), [period]);
  const rows = useMemo(() => allRows.filter((row) => row.date >= cutoff), [allRows, cutoff]);
  const lastDate = allRows[allRows.length - 1]?.date;

  const chartOptions = useMemo(() => buildChartOptions(), []);
  const durationChartOptions = useMemo(() => buildChartOptions(true), []);

  const pillsProps = { period, setPeriod, loading, fetchData, t };

  return (
    <div className="w-full px-4.5 md:px-6">
      <div className="mx-auto w-full max-w-screen-xl">
        {error && (
          <p className="py-3 text-center text-body-sm text-txt-danger">{error}</p>
        )}

        {/* Mobile layout */}
        <div className="lg:hidden">
          <div className="flex flex-col items-center gap-3 px-3 py-6">
            <h1 className="font-heading text-heading-sm font-semibold text-txt-black-900">
              {t("meta.title")}
            </h1>
            <PeriodPills {...pillsProps} />
          </div>

          <div>
            <div
              className={clx(
                "grid items-center border-b border-otl-gray-100 py-2",
                MOBILE_METRIC_GRID,
              )}
            >
              <span />
              <span className="text-center text-xs font-semibold uppercase tracking-wider text-txt-black-400">
                {t("trend")}
              </span>
              <span className="text-right text-xs font-semibold uppercase tracking-wider text-txt-black-400">
                {t("daily")}
              </span>
              <span className="text-right text-xs font-semibold uppercase tracking-wider text-txt-black-400">
                {t("total")}
              </span>
            </div>

            {METRICS.map((metric, index) => {
              const { color, colorH } = ROW_COLORS[index];
              return (
                <MetricRow
                  key={metric.key}
                  title={t(metric.labelKey)}
                  metricKey={metric.key}
                  rows={rows}
                  daily={dailyCallout(rows, metric.key)}
                  total={metricTotal(rows, metric.key)}
                  color={color}
                  colorH={colorH}
                  loading={loading}
                  mounted={mounted}
                />
              );
            })}
          </div>
        </div>

        {/* Desktop layout */}
        <div className="hidden lg:flex lg:w-full lg:flex-col lg:mb-6">
          <div className="flex flex-col items-center gap-3 px-3 py-6">
            <h1 className="font-heading text-heading-sm font-semibold text-txt-black-900">
              {t("meta.title")}
            </h1>
            <PeriodPills {...pillsProps} />
          </div>

          {/* Each row is as tall as when two rows filled the screen. */}
          <div className="grid grid-cols-3 auto-rows-[calc((100svh-12rem)/2)]">
            {METRICS.map((metric, index) => {
              const { color, colorH } = ROW_COLORS[index];
              return (
                <div key={metric.key} className="flex min-h-0 flex-col">
                  <MetricPanel
                    title={t(metric.labelKey)}
                    dailyLabel={t("daily")}
                    yesterdayLabel={t("yesterday")}
                    totalLabel={t(metric.key === "avg_visit_sec" ? "average" : "total")}
                    metricKey={metric.key}
                    rows={rows}
                    daily={dailyCallout(rows, metric.key)}
                    yesterday={yesterdayCallout(rows, metric.key)}
                    total={metricTotal(rows, metric.key)}
                    color={color}
                    colorH={colorH}
                    loading={loading}
                    mounted={mounted}
                    chartOptions={metric.key === "avg_visit_sec" ? durationChartOptions : chartOptions}
                    chartPixelRatio={chartPixelRatio}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {lastDate && <Breakdowns period={period} setPeriod={setPeriod} to={lastDate} locale={locale} t={t} />}
      </div>
    </div>
  );
}
