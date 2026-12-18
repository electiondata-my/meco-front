import { clx, numFormat } from "@lib/helpers";
import { METRICS_URL } from "@lib/metrics";
import { useEffect, useState } from "react";
import { PERIODS, type Period } from "./types";
import { periodStart } from "./utils";

type Source = "site" | "lake" | "api" | "mcp";
type Tab = { labelKey: string; dim: string };
type Panel = { titleKey: string; tabs: Tab[] };
type Row = { value: string; hits: number };

const SOURCES: Source[] = ["site", "lake", "api", "mcp"];

const LOCATION = (dim: string): Panel => ({
  titleKey: "breakdown.location",
  tabs: [{ labelKey: "breakdown.countries", dim }],
});

// Three panels per source, as in the shortlinks dashboard: where, what, and from where (or on what).
const PANELS: Record<Source, Panel[]> = {
  site: [
    LOCATION("country"),
    {
      titleKey: "breakdown.devices",
      tabs: [
        { labelKey: "breakdown.devices", dim: "device" },
        { labelKey: "breakdown.browsers", dim: "browser" },
      ],
    },
    { titleKey: "breakdown.referrers", tabs: [{ labelKey: "breakdown.referrers", dim: "source" }] },
  ],
  lake: [
    LOCATION("lake_country"),
    { titleKey: "breakdown.clients", tabs: [{ labelKey: "breakdown.clients", dim: "lake_client" }] },
    { titleKey: "breakdown.files", tabs: [{ labelKey: "breakdown.files", dim: "lake_dataset" }] },
  ],
  api: [
    LOCATION("api_country"),
    { titleKey: "breakdown.clients", tabs: [{ labelKey: "breakdown.clients", dim: "api_client" }] },
    { titleKey: "breakdown.endpoints", tabs: [{ labelKey: "breakdown.endpoints", dim: "api_endpoint" }] },
  ],
  mcp: [
    LOCATION("mcp_country"),
    { titleKey: "breakdown.clients", tabs: [{ labelKey: "breakdown.clients", dim: "mcp_client" }] },
    { titleKey: "breakdown.tools", tabs: [{ labelKey: "breakdown.tools", dim: "mcp_tool" }] },
  ],
};

const OTHERS = "\u0000others";
const COUNTRY_DIMS = ["country", "lake_country", "api_country", "mcp_country"];
const SOURCE_DIMS = ["source"];
const CLIENT_DIMS = ["lake_client", "api_client", "mcp_client"];
// Generic client groups get translated; AI assistant and language names are shown as they are.
const CLIENT_GROUPS: Record<string, string> = {
  "Web browser": "browser",
  "Bot / crawler": "bot",
  "Spreadsheet / BI": "spreadsheet",
  "Command line": "cli",
  Other: "other",
  Unknown: "unknown",
};
const BROWSERS: Record<string, string> = {
  chrome: "Chrome",
  safari: "Safari",
  firefox: "Firefox",
  opera: "Opera",
  ie: "Internet Explorer",
};

const flag = (cc: string) =>
  String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));

function makeLabel(locale: string, t: (key: string) => string) {
  const regions = new Intl.DisplayNames([locale], { type: "region" });
  return (dim: string, value: string): string => {
    if (COUNTRY_DIMS.includes(dim)) {
      if (!/^[A-Z]{2}$/.test(value) || value === "XX" || value === "T1") return t("breakdown.unknown");
      let name = value;
      try {
        name = regions.of(value) ?? value;
      } catch {}
      return `${flag(value)}  ${name}`;
    }
    if (SOURCE_DIMS.includes(dim) && !value) return t("breakdown.direct");
    if (dim === "device") return t(`breakdown.device.${value}`);
    if (dim === "browser") return BROWSERS[value] ?? t("breakdown.unknown");
    if (CLIENT_DIMS.includes(dim) && CLIENT_GROUPS[value]) return t(`breakdown.client.${CLIENT_GROUPS[value]}`);
    return value || t("breakdown.unknown");
  };
}

function BreakdownPanel({
  panel,
  from,
  to,
  t,
  label,
}: {
  panel: Panel;
  from: string;
  to: string;
  t: (key: string) => string;
  label: (dim: string, value: string) => string;
}) {
  const [active, setActive] = useState(0);
  const [data, setData] = useState<{ rows: Row[]; total: number } | null>(null);
  const dim = panel.tabs[active].dim;

  useEffect(() => {
    let cancelled = false;
    setData(null);
    fetch(`${METRICS_URL}/breakdown?dim=${dim}&from=${from}&to=${to}&limit=50`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((json) => !cancelled && setData({ rows: json.data ?? [], total: json.total ?? 0 }))
      .catch(() => !cancelled && setData({ rows: [], total: 0 }));
    return () => {
      cancelled = true;
    };
  }, [dim, from, to]);

  // Values under 0.5% of hits (shown as 0%) go into one Others row at the end, together with values past the
  // fetched top 50 and the client group "Other".
  const total = data?.total ?? 0;
  const kept = (data?.rows ?? []).filter(
    (row) => row.hits / total >= 0.005 && !(CLIENT_DIMS.includes(dim) && row.value === "Other"),
  );
  const others = total - kept.reduce((sum, row) => sum + row.hits, 0);
  const rows = others > 0 ? [...kept, { value: OTHERS, hits: others }] : kept;

  return (
    <section className="flex min-w-0 flex-col">
      <div className="flex h-10 items-center gap-2 border-b border-otl-gray-200">
        <h3 className="mr-auto text-body-md font-semibold text-txt-black-900">{t(panel.titleKey)}</h3>
        {panel.tabs.length > 1 && (
          <div className="flex gap-4 self-stretch">
            {panel.tabs.map((tab, i) => (
              <button
                key={tab.dim}
                onClick={() => setActive(i)}
                className={clx(
                  "relative text-body-sm font-medium transition",
                  i === active
                    ? "text-txt-black-900 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-t after:bg-txt-black-900"
                    : "text-txt-black-500 hover:text-txt-black-900",
                )}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="thin-scrollbar py-1 lg:h-[22rem] lg:overflow-y-auto lg:pr-1">
        {!data ? (
          <p className="py-8 text-center text-body-sm text-txt-black-500">…</p>
        ) : !data.rows.length ? (
          <p className="py-8 text-center text-body-sm text-txt-black-500">{t("no_data")}</p>
        ) : (
          rows.map((row) => (
            <div
              key={row.value}
              className="grid grid-cols-[minmax(0,1fr)_auto_2.75rem] gap-x-2.5 gap-y-1.5 rounded-lg px-2 py-2 text-body-sm hover:bg-bg-washed"
            >
              <span className="truncate text-txt-black-900" title={row.value === OTHERS ? undefined : row.value}>
                {row.value === OTHERS ? t("breakdown.others") : label(dim, row.value)}
              </span>
              <span className="font-medium tabular-nums text-txt-black-900">
                {numFormat(row.hits, "standard", 0, "short", "en-GB")}
              </span>
              <span className="text-right text-body-xs tabular-nums text-txt-black-500">
                {`${Math.round((row.hits / total) * 100)}%`}
              </span>
              <span className="col-span-3 h-1 overflow-hidden rounded-sm bg-bg-washed">
                <span
                  className="block h-full rounded-sm bg-bg-black-900"
                  style={{ width: `${(row.hits / total) * 100}%` }}
                />
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function Pills<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  label: (v: T) => string;
}) {
  return (
    <div className="flex rounded-lg border border-otl-gray-200 p-0.5">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={clx(
            "rounded-md px-3 py-1 text-body-sm font-medium transition",
            value === o
              ? "bg-bg-black-900 text-txt-white"
              : "text-txt-black-500 hover:text-txt-black-900",
          )}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

/** Breakdowns of one source at a time. The period is shared with the tiles above; the latest day is `to`. */
export default function Breakdowns({
  period,
  setPeriod,
  to,
  locale,
  t,
}: {
  period: Period;
  setPeriod: (p: Period) => void;
  to: string;
  locale: string;
  t: (key: string) => string;
}) {
  const [source, setSource] = useState<Source>("site");
  const from = periodStart(period);
  const label = makeLabel(locale, t);

  return (
    <div className="pt-6 pb-10">
      <div className="mb-4 flex flex-col items-center gap-2">
        <Pills options={SOURCES} value={source} onChange={setSource} label={(s) => t(`breakdown.source.${s}`)} />
        <Pills options={PERIODS} value={period} onChange={setPeriod} label={(p) => t(`period.${p}`)} />
      </div>

      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-3">
        {PANELS[source].map((panel) => (
          <BreakdownPanel
            key={`${source}:${panel.titleKey}`}
            panel={panel}
            from={from}
            to={to}
            t={t}
            label={label}
          />
        ))}
      </div>
    </div>
  );
}
