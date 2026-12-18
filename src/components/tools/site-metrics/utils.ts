import { numFormat } from "@lib/helpers";
import { DATE_FROM, type MetricKey, type Period, type SiteMetricsRow } from "./types";

/** First date (YYYY-MM-DD) of a period. */
export function periodStart(period: Period): string {
  if (period === "all") return DATE_FROM;
  const days: Record<Exclude<Period, "all">, number> = { "7d": 7, "30d": 30, "90d": 90 };
  const d = new Date();
  d.setDate(d.getDate() - days[period]);
  return d.toISOString().slice(0, 10);
}

// Timestamps come as "YYYY-MM-DD HH:MM:SS"; Luxon needs ISO 8601 with T + timezone.
export function toUtcIso(s: string): string {
  const withT = s.replace(" ", "T");
  return /[Zz]|[+-]\d{2}:?\d{2}$/.test(withT) ? withT : withT + "Z";
}

export function rowValue(row: SiteMetricsRow, key: MetricKey): number {
  return row[key] ?? 0;
}

/** Rows to plot: drop today's partial day unless it already exceeds yesterday. */
export function chartRows(rows: SiteMetricsRow[], key: MetricKey): SiteMetricsRow[] {
  if (rows.length < 2) return rows;
  const today = rowValue(rows[rows.length - 1], key);
  const yesterday = rowValue(rows[rows.length - 2], key);
  return today > yesterday ? rows : rows.slice(0, -1);
}

export function latestDaily(rows: SiteMetricsRow[], key: MetricKey): number {
  if (!rows.length) return 0;
  return rowValue(rows[rows.length - 1], key);
}

/** Daily callout value: latest day, or today − yesterday for cumulative api_users. */
export function dailyCallout(rows: SiteMetricsRow[], key: MetricKey): number {
  if (key === "api_users") {
    if (rows.length < 2) return 0;
    return (
      rowValue(rows[rows.length - 1], key) -
      rowValue(rows[rows.length - 2], key)
    );
  }
  return latestDaily(rows, key);
}

/** Previous day callout value, with cumulative api_users converted to a daily delta. */
export function yesterdayCallout(rows: SiteMetricsRow[], key: MetricKey): number {
  if (key === "api_users") {
    if (rows.length < 3) return 0;
    return (
      rowValue(rows[rows.length - 2], key) -
      rowValue(rows[rows.length - 3], key)
    );
  }
  if (rows.length < 2) return 0;
  return rowValue(rows[rows.length - 2], key);
}

export function metricTotal(rows: SiteMetricsRow[], key: MetricKey): number {
  if (key === "api_users") {
    return latestDaily(rows, key);
  }
  // Time spent: the average visit across the period, not a sum of daily averages.
  if (key === "avg_visit_sec") {
    const visits = rows.reduce((sum, row) => sum + row.visits, 0);
    const seconds = rows.reduce((sum, row) => sum + (row.avg_visit_sec ?? 0) * row.visits, 0);
    return visits ? seconds / visits : 0;
  }
  return rows.reduce((sum, row) => sum + rowValue(row, key), 0);
}

/** "25s", "1m 40s", "2h 5m" */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

export function formatDaily(value: number, key?: MetricKey): string {
  if (key === "avg_visit_sec") return formatDuration(value);
  const formatted = numFormat(
    Math.abs(value),
    "standard",
    0,
    "short",
    "en-GB",
  );
  if (value < 0) return `-${formatted}`;
  return `+${formatted}`;
}

export function formatTotal(value: number, key?: MetricKey): string {
  if (key === "avg_visit_sec") return formatDuration(value);
  return numFormat(value, "standard", 0, "short", "en-GB");
}

export function formatAxis(value: number | string): string {
  return numFormat(Number(value), "compact", 0, "short", "en-GB");
}

export function formatTooltipValue(value: number | string): string {
  return numFormat(Number(value), "standard", 0, "short", "en-GB");
}
