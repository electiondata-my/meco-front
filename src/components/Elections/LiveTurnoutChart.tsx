import "chart.js/auto";
import { Fragment, useEffect, useRef, useState } from "react";
import { Line } from "react-chartjs-2";
import EthnicityTurnoutChart, { type EthnicityTurnout } from "./EthnicityTurnoutChart";
import SeatTurnoutChart, { type SeatTurnout } from "./SeatTurnoutChart";

// The live file is self-describing: `meta` carries the series keys, ethnic groups, the
// projection cut-off and every label per locale, so the page needs no config or i18n keys.
type LiveStrings = {
  title: string;
  time: string;
  as_of: string;
  hourly: string;
  by_ethnicity: string;
  now: string;
  projected: string;
  share_of_voters: string;
  note: string;
  series: Record<string, string>;
  bars: Record<string, string>; // "current", plus the reference series key (e.g. "se12")
  groups: Record<string, string>;
  by_seat?: string;
  uncontested?: string;
};

type LiveMeta = {
  projected_from: string | null; // hide the ethnicity projection before this HH:MM (MYT)
  series: { reference: string; ge15: string; current: string; forecast: string };
  groups: string[];
  uncertain_groups: string[];
  uncontested_seats?: string[];
  i18n: Record<string, LiveStrings>;
};

type TurnoutData = {
  latest: { time: string; turnout: number; timestamp: string } | null;
  time: string[];
  meta: LiveMeta;
  ethnicity?: EthnicityTurnout | null;
  seats?: SeatTurnout | null;
  [series: string]: unknown;
};

interface Props {
  url: string;
  locale: string;
}

// Today in red (dashed for the forecast), the reference election in black, GE-15 in blue.
// The ethnicity bars use the same scheme.
const NOW_COLOR = "#d7292f";
const REF_LIGHT = "#000000";
const REF_DARK = "#ffffff";
const GE15_LIGHT = "#031a93";
const GE15_DARK = "#7c9cff";
const AXIS_FONT_FAMILY =
  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const MOBILE_CHART_HEIGHT = 380;
const DESKTOP_CHART_HEIGHT = 420;
const LABEL_OFFSET = 10;
const MIN_LABEL_GAP = 18;
const REFRESH_MS = 5 * 60 * 1000;

function lastValueIndex(arr: (number | null)[]): number {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] != null) return i;
  }
  return -1;
}

function lastValue(arr: (number | null)[]): number {
  const i = lastValueIndex(arr);
  return i >= 0 ? (arr[i] as number) : 0;
}

// Values arrive rounded to 1dp upstream, so toFixed(1) only pads (7 -> "7.0"), never re-rounds.
const pct = (v: number) => `${v.toFixed(1)}%`;

function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const check = () => setDark(document.documentElement.classList.contains("dark"));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

// Italicise "Live" in the Malay title ("Peratus Keluar Live"), where it's a loanword.
function renderTitle(title: string, locale: string) {
  if (!locale.startsWith("ms") || !title.includes("Live")) return title;
  const [before, after] = title.split("Live");
  return (
    <>
      {before}
      <em>Live</em>
      {after}
    </>
  );
}

export default function LiveTurnoutChart({ url, locale }: Props) {
  const [isMobile, setIsMobile] = useState(false);
  const dark = useDarkMode();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chartRef = useRef<any>(null);
  // react-chartjs-2 only reads `plugins` when the chart is created, so the end-label plugin
  // reads its text through this ref to pick up each 5-minute refresh.
  const endLabelsRef = useRef<Record<string, { text: string; color: string }>>({});
  const [data, setData] = useState<TurnoutData | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"hourly" | "ethnicity" | "seat">("ethnicity");

  // Fetch in the browser and refresh every 5 minutes, matching the worker's write cadence.
  // A unique query per request bypasses the edge cache, which can serve stale copies
  // (seen at the KUL PoP despite the worker's purge); no-store skips the browser cache.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const json: TurnoutData = await res.json();
        if (!cancelled) setData(json);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [url]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // On mobile a tap opens the tooltip; dismiss it when tapping anywhere off the chart.
  useEffect(() => {
    if (!isMobile) return;
    const dismiss = (e: Event) => {
      const chart = chartRef.current;
      if (!chart || chart.canvas.contains(e.target as Node)) return;
      chart.setActiveElements([]);
      chart.tooltip?.setActiveElements([], { x: 0, y: 0 });
      chart.update();
    };
    document.addEventListener("touchstart", dismiss);
    document.addEventListener("click", dismiss);
    return () => {
      document.removeEventListener("touchstart", dismiss);
      document.removeEventListener("click", dismiss);
    };
  }, [isMobile]);

  const chartHeight = isMobile ? MOBILE_CHART_HEIGHT : DESKTOP_CHART_HEIGHT;

  // Keep the last good data on a failed refresh; hide the section only if nothing ever loaded.
  if (!data && failed) return null;

  const latest = data?.latest ?? null;
  const t = data ? data.meta.i18n[locale] ?? data.meta.i18n["en-GB"] : null;
  const asOfLabel = latest && t ? `(${pct(latest.turnout)} ${t.as_of} ${latest.time})` : "";
  const title = (
    <h4 className="text-center font-heading text-heading-2xs font-bold">
      {t ? renderTitle(t.title, locale) : "\u00a0"}
      {asOfLabel && <span className="font-normal"> {asOfLabel}</span>}
    </h4>
  );

  if (!data || !t) {
    return (
      <div className="space-y-6">
        {title}
        <div style={{ height: chartHeight }} />
      </div>
    );
  }

  const se15Color = dark ? REF_DARK : REF_LIGHT;
  const se16Color = NOW_COLOR;
  const ge15Color = dark ? GE15_DARK : GE15_LIGHT;
  const tickColor = dark ? "#A1A1AA" : "#52525B";
  const gridColor = dark ? "rgba(161, 161, 170, 0.10)" : "rgba(113, 113, 122, 0.08)";

  const { reference: refKey, ge15: ge15Key, current: nowKey, forecast: forecastKey } = data.meta.series;
  const refAnnotation = t.series[refKey];
  const ge15Annotation = t.series[ge15Key];
  const nowAnnotation = t.series[nowKey];
  const forecastPrefix = t.series[forecastKey];
  const projectedFrom = data.meta.projected_from;
  const series = (key: string) => data[key] as (number | null)[];
  const ge15Val = lastValue(series(ge15Key));
  const se15Val = lastValue(series(refKey));
  // Once polls close the forecast goes null, so label the actual current-election line instead.
  const hasForecast = lastValueIndex(series(forecastKey)) > lastValueIndex(series(nowKey));
  const se16EndKey = hasForecast ? forecastKey : nowKey;
  const se16EndName = hasForecast ? forecastPrefix : nowAnnotation;
  const se16EndVal = lastValue(series(se16EndKey));

  const ge15Text = `${ge15Annotation}: ${pct(ge15Val)}`;
  const se15Text = `${refAnnotation}: ${pct(se15Val)}`;
  const se16EndText = `${se16EndName}: ${pct(se16EndVal)}`;

  const lineBase = {
    tension: 0.3,
    pointRadius: 3,
    pointHoverRadius: 5,
    borderWidth: 2.5,
    spanGaps: false,
  };

  const chartData = {
    labels: data.time,
    datasets: [
      { ...lineBase, label: refKey, data: series(refKey), borderColor: se15Color, backgroundColor: se15Color },
      { ...lineBase, label: ge15Key, data: series(ge15Key), borderColor: ge15Color, backgroundColor: ge15Color },
      { ...lineBase, label: nowKey, data: series(nowKey), borderColor: se16Color, backgroundColor: se16Color },
      {
        ...lineBase,
        label: forecastKey,
        data: series(forecastKey),
        borderColor: se16Color,
        backgroundColor: se16Color,
        borderDash: [6, 6],
      },
    ],
  };

  // Each series is direct-labelled in the right margin, aligned to its line's endpoint.
  endLabelsRef.current = {
    [ge15Key]: { text: ge15Text, color: ge15Color },
    [refKey]: { text: se15Text, color: se15Color },
    [se16EndKey]: { text: se16EndText, color: se16Color },
  };

  const endLabelPlugin = {
    id: "endLabels",
    afterDatasetsDraw(chart: {
      ctx: CanvasRenderingContext2D;
      chartArea: { top: number; bottom: number };
      data: { datasets: { label?: string; data: (number | null)[] }[] };
      getDatasetMeta: (i: number) => { data: { x: number; y: number }[] };
    }) {
      const { ctx } = chart;
      const labels: { text: string; color: string; x: number; y: number }[] = [];
      chart.data.datasets.forEach((dataset, di) => {
        const spec = dataset.label ? endLabelsRef.current[dataset.label] : undefined;
        if (!spec) return;
        const idx = lastValueIndex(dataset.data);
        const point = chart.getDatasetMeta(di).data[idx];
        if (!point) return;
        labels.push({ text: spec.text, color: spec.color, x: point.x, y: point.y });
      });
      // Push overlapping labels apart to a minimum gap, keeping them inside the chart area.
      labels.sort((a, b) => a.y - b.y);
      for (let i = 1; i < labels.length; i++) {
        labels[i].y = Math.max(labels[i].y, labels[i - 1].y + MIN_LABEL_GAP);
      }
      for (let i = labels.length - 1; i >= 0; i--) {
        const limit = i === labels.length - 1 ? chart.chartArea.bottom : labels[i + 1].y - MIN_LABEL_GAP;
        labels[i].y = Math.min(labels[i].y, limit);
      }
      ctx.save();
      ctx.font = `600 13px ${AXIS_FONT_FAMILY}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      labels.forEach((label) => {
        ctx.fillStyle = label.color;
        ctx.fillText(label.text, label.x + LABEL_OFFSET, label.y);
      });
      ctx.restore();
    },
  };

  // Dashed vertical guide at the hovered point so it's clear which hour is being read.
  const crosshairPlugin = {
    id: "crosshair",
    beforeDatasetsDraw(chart: {
      ctx: CanvasRenderingContext2D;
      chartArea: { top: number; bottom: number };
      tooltip?: { getActiveElements: () => { element: { x: number } }[] };
    }) {
      const active = chart.tooltip?.getActiveElements() ?? [];
      if (active.length === 0) return;
      const x = active[0].element.x;
      const { ctx, chartArea } = chart;
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = dark ? "rgba(228, 228, 231, 0.5)" : "rgba(82, 82, 91, 0.45)";
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      ctx.restore();
    },
  };

  // Tooltip: single current-election line (dedupe actual vs forecast at the join),
  // ordered ge15 → current → reference.
  const tooltipRank: Record<string, number> = { [ge15Key]: 0, [nowKey]: 1, [forecastKey]: 1, [refKey]: 2 };
  const tooltipName: Record<string, string> = {
    [refKey]: refAnnotation,
    [ge15Key]: ge15Annotation,
    [nowKey]: nowAnnotation,
    [forecastKey]: forecastPrefix,
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { left: 8, right: isMobile ? 12 : 172, top: isMobile ? 4 : 12, bottom: 12 } },
    interaction: { mode: "index" as const, intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        bodySpacing: 6,
        padding: 10,
        boxPadding: 6,
        bodyAlign: "right" as const,
        itemSort: (a: { dataset: { label?: string } }, b: { dataset: { label?: string } }) =>
          (tooltipRank[a.dataset.label ?? ""] ?? 9) - (tooltipRank[b.dataset.label ?? ""] ?? 9),
        filter: (ctx: { dataset: { label?: string }; dataIndex: number; parsed: { y: number | null } }) => {
          if (ctx.parsed.y == null) return false;
          if (ctx.dataset.label === forecastKey && series(nowKey)[ctx.dataIndex] != null) return false;
          return true;
        },
        callbacks: {
          label: (ctx: { dataset: { label?: string }; parsed: { y: number | null } }) => {
            const name = ctx.dataset.label ? tooltipName[ctx.dataset.label] ?? ctx.dataset.label : "";
            return `${name}: ${pct(ctx.parsed.y ?? 0)}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: tickColor,
          font: { family: AXIS_FONT_FAMILY, size: isMobile ? 12 : 14, weight: 500 },
          padding: 8,
          autoSkip: false,
          maxRotation: 0,
          minRotation: 0,
          // On mobile show every other hour so labels don't collide.
          callback: (_val: number | string, index: number) =>
            isMobile && index % 2 !== 0 ? "" : data.time[index],
        },
      },
      y: {
        beginAtZero: true,
        max: 80,
        border: { display: false },
        grid: { color: gridColor },
        ticks: {
          color: tickColor,
          font: { family: AXIS_FONT_FAMILY, size: isMobile ? 12 : 14, weight: 500 },
          padding: 8,
          callback: (val: number | string) => `${val}%`,
        },
      },
    },
  };

  // On mobile the end-of-line labels can't fit, so use a compact legend instead.
  const legendItems = [
    { color: ge15Color, dashed: false, name: ge15Annotation, value: pct(ge15Val) },
    { color: se16Color, dashed: hasForecast, name: se16EndName, value: pct(se16EndVal) },
    { color: se15Color, dashed: false, name: refAnnotation, value: pct(se15Val) },
  ];

  // The ethnicity and seat estimates can be missing from a run; hide their tabs and fall back to hourly.
  const ethnicity = data.ethnicity ?? null;
  const seats = data.seats && data.meta.uncontested_seats && t.by_seat ? data.seats : null;
  const showProjected = !projectedFrom || (latest != null && latest.time >= projectedFrom);
  const tabs = [
    { key: "hourly" as const, label: t.hourly },
    ...(ethnicity ? [{ key: "ethnicity" as const, label: t.by_ethnicity }] : []),
    ...(seats ? [{ key: "seat" as const, label: t.by_seat as string }] : []),
  ];
  const activeView = tabs.some((tab) => tab.key === view) ? view : "hourly";
  const showEthnicity = activeView === "ethnicity" && ethnicity != null;
  const toggleBtn = (active: boolean) =>
    `flex h-full items-center justify-center rounded-md px-3 text-body-sm font-medium transition-all ${
      active ? "border border-otl-gray-200 bg-bg-dialog-active text-txt-black-900 shadow-button" : "text-txt-black-500"
    }`;
  const toggle = tabs.length > 1 && (
    <div className="flex justify-center pb-[5px]">
      <div className="inline-grid h-[34px] grid-flow-col rounded-lg bg-bg-washed p-0.5">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={activeView === tab.key}
            onClick={() => setView(tab.key)}
            className={toggleBtn(activeView === tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );

  const tableSeries = [
    { label: ge15Annotation, values: series(ge15Key) },
    { label: refAnnotation, values: series(refKey) },
    { label: nowAnnotation, values: series(nowKey) },
    { label: forecastPrefix, values: series(forecastKey) },
  ];

  return (
    <div className="space-y-6">
      {title}
      {toggle}
      <div className={`mx-auto w-full ${activeView === "seat" ? "" : "lg:w-3/4"}`}>
        {activeView === "seat" && seats ? (
          <SeatTurnoutChart
            seats={seats}
            uncontested={data.meta.uncontested_seats ?? []}
            benchmarkKey={refKey}
            showProjected={showProjected}
            time={latest?.time ?? null}
            strings={{ now: t.now, final: t.bars.current, projected: t.projected, benchmark: t.bars[refKey], uncontested: t.uncontested ?? "" }}
            nowColor={se16Color}
            benchmarkColor={se15Color}
          />
        ) : showEthnicity && ethnicity ? (
          <EthnicityTurnoutChart
            ethnicity={ethnicity}
            time={latest?.time ?? null}
            benchmarkKey={refKey}
            groups={data.meta.groups}
            uncertainGroups={data.meta.uncertain_groups}
            showProjected={showProjected}
            strings={{
              now: t.now,
              projected: t.projected,
              note: t.note,
              shareOfVoters: t.share_of_voters,
              se16: t.bars.current,
              benchmark: t.bars[refKey],
              groups: t.groups,
            }}
            dark={dark}
            isMobile={isMobile}
            height={chartHeight}
          />
        ) : (
          <>
            {isMobile && (
              <div className="flex justify-center">
                <div className="grid grid-cols-[auto_auto_auto] items-center gap-x-2 gap-y-1.5 text-body-sm text-txt-black-700">
                  {legendItems.map((item) => (
                    <Fragment key={item.name}>
                      <span
                        className="inline-block w-5 shrink-0"
                        style={{ borderTop: `2.5px ${item.dashed ? "dashed" : "solid"} ${item.color}` }}
                      />
                      <span className="text-right">{item.name}:</span>
                      <span>{item.value}</span>
                    </Fragment>
                  ))}
                </div>
              </div>
            )}
            <div style={{ height: chartHeight }}>
              <Line
                key={`${dark ? "dark" : "light"}-${isMobile ? "m" : "d"}`}
                ref={chartRef}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                data={chartData as any}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                options={chartOptions as any}
                plugins={(isMobile ? [crosshairPlugin] : [endLabelPlugin, crosshairPlugin]) as any}
              />
            </div>
          </>
        )}
      </div>

      {/* Machine-readable copy of the chart data (canvas isn't scrapeable) */}
      <table className="sr-only">
        <caption>{t.title} {asOfLabel}</caption>
        <thead>
          <tr>
            <th>{t.time}</th>
            {tableSeries.map((s) => <th key={s.label}>{s.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.time.map((time, i) => (
            <tr key={time}>
              <th>{time}</th>
              {tableSeries.map((s) => <td key={s.label}>{s.values[i] == null ? "" : pct(s.values[i] as number)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
