export type Period = "7d" | "30d" | "90d" | "all";
export const PERIODS: Period[] = ["7d", "30d", "90d", "all"];

export interface SiteMetricsRow {
  date: string;
  visits: number;
  views: number;
  avg_visit_sec: number | null;
  queries: number;
  downloads: number;
  api_users: number | null;
  api_hits: number;
  lake_hits: number;
  mcp_hits: number;
}

export type MetricKey = keyof Omit<SiteMetricsRow, "date">;

export const DATE_FROM = "2026-01-27";

export const METRICS: {
  key: MetricKey;
  labelKey: string;
}[] = [
  { key: "visits", labelKey: "chart.visits" },
  { key: "views", labelKey: "chart.page_views" },
  { key: "avg_visit_sec", labelKey: "chart.time_spent" },
  { key: "downloads", labelKey: "chart.dataset_downloads" },
  { key: "lake_hits", labelKey: "chart.data_lake_hits" },
  { key: "queries", labelKey: "chart.queries_built" },
  { key: "api_users", labelKey: "chart.api_users" },
  { key: "api_hits", labelKey: "chart.api_hits" },
  { key: "mcp_hits", labelKey: "chart.mcp_hits" },
];
