import "chart.js/auto";
import { Bar } from "react-chartjs-2";

// Groups vary by election (malay/chinese/indian for Melaka; five groups for Sarawak). Any
// group in the feed but not charted (e.g. "other") still counts toward the electorate.
// Each group may also carry the reference election's turnout under its series key (e.g. se12),
// with `${key}_citable` false when that estimate failed out-of-sample validation.
export type EthnicityTurnout = Record<
  string,
  { registered: number; current: number; projected: number | null } & Record<string, number | boolean | null | undefined>
>;

export interface EthnicityStrings {
  now: string;
  projected: string;
  note: string;
  shareOfVoters: string;
  se16: string;
  benchmark: string;
  groups: Record<string, string>;
}

interface Props {
  ethnicity: EthnicityTurnout;
  time: string | null;
  benchmarkKey: string; // reference election's key in each group, e.g. "se12"
  groups: string[];
  uncertainGroups: string[]; // asterisked and hatched
  showProjected: boolean;
  strings: EthnicityStrings;
  dark: boolean;
  isMobile: boolean;
  height: number;
}

const AXIS_FONT_FAMILY =
  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

// Values arrive rounded to 1dp upstream, so toFixed(1) only pads, never re-rounds.
const pct = (v: number) => `${v.toFixed(1)}%`;
const NOW_COLOR = "#d7292f";

// Diagonal-line fill for projected and less certain bars. Built lazily at draw time (needs a DOM).
const HATCH = 10;
const hatchCache = new Map<string, CanvasPattern>();
function hatch(color: string): CanvasPattern | string {
  const cached = hatchCache.get(color);
  if (cached) return cached;
  const tile = document.createElement("canvas");
  tile.width = HATCH;
  tile.height = HATCH;
  const tctx = tile.getContext("2d");
  if (!tctx) return color;
  tctx.strokeStyle = color;
  tctx.lineWidth = 1.5;
  tctx.beginPath();
  // Main diagonal plus the two corner stubs, so the stripes join seamlessly across tiles.
  for (const [x0, y0, x1, y1] of [
    [0, HATCH, HATCH, 0],
    [-1, 1, 1, -1],
    [HATCH - 1, HATCH + 1, HATCH + 1, HATCH - 1],
  ]) {
    tctx.moveTo(x0, y0);
    tctx.lineTo(x1, y1);
  }
  tctx.stroke();
  const pattern = tctx.createPattern(tile, "repeat");
  if (!pattern) return color;
  hatchCache.set(color, pattern);
  return pattern;
}

export default function EthnicityTurnoutChart({ ethnicity, time, benchmarkKey, groups: GROUPS, uncertainGroups, showProjected, strings, dark, isMobile, height }: Props) {
  const rgb = dark ? "255, 255, 255" : "0, 0, 0";
  const tickColor = dark ? "#A1A1AA" : "#52525B";
  const gridColor = dark ? "rgba(161, 161, 170, 0.10)" : "rgba(113, 113, 122, 0.08)";
  // Current election in red (solid now, hatched for the projection); the benchmark in black.
  const se16Color = NOW_COLOR;
  const solid = GROUPS.map(() => se16Color);
  const benchmarkColor = `rgb(${rgb})`;
  // Less certain bars are hatched with an outline: uncertain groups (asterisked) and any
  // benchmark estimate that isn't validated out of sample.
  const se16Hatched = GROUPS.map((g) => uncertainGroups.includes(g));
  const benchmarkHatched = GROUPS.map((g) => ethnicity[g][`${benchmarkKey}_citable`] === false);
  const barFill = (color: string, hatched: boolean[]) => (c: { dataIndex: number }) =>
    hatched[c.dataIndex] ? hatch(color) : color;
  const barBorder = (hatched: boolean[]) => hatched.map((h) => (h ? 1.5 : 0));

  // projected is null once polls close, when the projection no longer applies.
  const pollsOpen = GROUPS.every((g) => ethnicity[g].projected != null);
  // Before the election's cut-off the projection hasn't settled, so it isn't shown.
  const hasProjection = pollsOpen && showProjected;

  // Two-line x-axis label: group name, then its share of the whole electorate. On mobile only
  // the first group spells out "of voters"; the rest show just the percentage.
  const electorate = Object.values(ethnicity).reduce((sum, e) => sum + e.registered, 0);
  const labels = GROUPS.map((g, i) => {
    const share = `${((ethnicity[g].registered / electorate) * 100).toFixed(1)}%`;
    return [
      uncertainGroups.includes(g) ? `${strings.groups[g]}*` : strings.groups[g],
      `(${isMobile && i > 0 ? share : strings.shareOfVoters.replace("{{share}}", share)})`,
    ];
  });

  const hasBenchmark = GROUPS.every((g) => typeof ethnicity[g][benchmarkKey] === "number");
  const benchmarkColors = GROUPS.map(() => benchmarkColor);

  // valueColors is read by valueLabelPlugin; Chart.js ignores the extra key.
  const datasets = [
    {
      // After polls close there's no projection, so the current figure is the final one.
      label: pollsOpen ? (time ? `${strings.now} (${time})` : strings.now) : strings.se16,
      data: GROUPS.map((g) => ethnicity[g].current),
      backgroundColor: barFill(se16Color, se16Hatched),
      borderColor: solid,
      borderWidth: barBorder(se16Hatched),
      valueColors: solid,
    },
    ...(hasProjection
      ? [
          {
            label: strings.projected,
            data: GROUPS.map((g) => ethnicity[g].projected),
            backgroundColor: barFill(se16Color, GROUPS.map(() => true)),
            borderColor: solid,
            borderWidth: 1.5,
            valueColors: solid,
          },
        ]
      : []),
    ...(hasBenchmark
      ? [
          {
            label: strings.benchmark,
            data: GROUPS.map((g) => ethnicity[g][benchmarkKey] as number),
            backgroundColor: barFill(benchmarkColor, benchmarkHatched),
            borderColor: benchmarkColors,
            borderWidth: barBorder(benchmarkHatched),
            valueColors: benchmarkColors,
          },
        ]
      : []),
  ];

  // Value label above each bar; reads chart.data so it stays current on every refresh.
  const valueLabelPlugin = {
    id: "valueLabels",
    afterDatasetsDraw(chart: {
      ctx: CanvasRenderingContext2D;
      data: { datasets: { data: (number | null)[]; valueColors: string[] }[] };
      getDatasetMeta: (i: number) => { hidden: boolean | null; data: { x: number; y: number }[] };
    }) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = `600 ${isMobile ? 9 : 13}px ${AXIS_FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      chart.data.datasets.forEach((dataset, di) => {
        const meta = chart.getDatasetMeta(di);
        if (meta.hidden) return;
        meta.data.forEach((bar, i) => {
          const v = dataset.data[i];
          if (v == null) return;
          ctx.fillStyle = dataset.valueColors[i];
          ctx.fillText(pct(v), bar.x, bar.y - 4);
        });
      });
      ctx.restore();
    },
  };

  // Chart.js has no legend-to-chart gap option, so pad the legend's fitted height.
  const legendGapPlugin = {
    id: "legendGap",
    beforeInit(chart: { legend: { fit: () => void; height: number } }) {
      const fit = chart.legend.fit;
      chart.legend.fit = function () {
        fit.call(this);
        this.height += 43;
      };
    },
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    // Negative top padding lifts the legend so its row lines up with the HTML legend on the
    // By Seat tab (legend items start labels.padding = 10px below this); the legend gap above
    // is widened by the same 31px so the bars stay where they were.
    layout: { padding: { top: -7 } },
    plugins: {
      legend: {
        position: "top" as const,
        labels: { color: tickColor, font: { family: AXIS_FONT_FAMILY, size: isMobile ? 12 : 14 }, boxWidth: 14 },
      },
      tooltip: {
        callbacks: {
          label: (ctx: { dataset: { label?: string }; parsed: { y: number | null } }) =>
            `${ctx.dataset.label ?? ""}: ${pct(ctx.parsed.y ?? 0)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: tickColor, font: { family: AXIS_FONT_FAMILY, size: isMobile ? 10 : 14, weight: 500 } },
      },
      y: {
        beginAtZero: true,
        suggestedMax: 80,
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

  return (
    <div>
      <div style={{ height }}>
        <Bar
          key={`${dark ? "dark" : "light"}-${isMobile ? "m" : "d"}`}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          data={{ labels, datasets } as any}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          options={chartOptions as any}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          plugins={[valueLabelPlugin, legendGapPlugin] as any}
        />
      </div>
      <p className="mx-auto mt-3 max-w-xl text-center text-body-xs text-txt-black-500">{strings.note}</p>
    </div>
  );
}
