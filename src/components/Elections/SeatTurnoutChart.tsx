import { Fragment, useEffect, useState } from "react";

export type SeatTurnout = Record<string, { current: number; projected: number | null } & Record<string, number | null>>;

interface Props {
  seats: SeatTurnout;
  uncontested: string[];
  benchmarkKey: string; // reference election's key in each seat, e.g. "se12"
  showProjected: boolean;
  time: string | null;
  strings: { now: string; final: string; projected: string; benchmark: string; uncontested: string };
  nowColor: string;
  benchmarkColor: string;
}

const AXIS_MAX = 100;
const pct = (v: number) => `${v.toFixed(1)}%`;
const seatNumber = (name: string) => Number(name.match(/\d+/)?.[0] ?? 0);
const hatchFill = (color: string) =>
  `repeating-linear-gradient(135deg, ${color} 0 1.5px, transparent 1.5px 5px)`;

// One thin bullet row per seat on a shared 0–100% axis: solid bar = now, hatched extension =
// projected, tick = reference election. Uncontested seats are listed, greyed, with no bars.
export default function SeatTurnoutChart({
  seats,
  uncontested,
  benchmarkKey,
  showProjected,
  time,
  strings,
  nowColor,
  benchmarkColor,
}: Props) {
  // Tooltip seat: set on hover (desktop) or tap (mobile); a tap elsewhere dismisses it.
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    const dismiss = (e: Event) => {
      if (!(e.target as Element).closest?.("[data-seat-row]")) setActive(null);
    };
    document.addEventListener("click", dismiss);
    return () => document.removeEventListener("click", dismiss);
  }, [active]);

  // projected is null once polls close, when the current figure is the final one.
  const pollsOpen = Object.values(seats).every((s) => s.projected != null);
  const hasProjection = pollsOpen && showProjected;
  const names = [...Object.keys(seats), ...uncontested].sort((a, b) => seatNumber(a) - seatNumber(b));
  const w = (v: number) => `${(Math.min(v, AXIS_MAX) / AXIS_MAX) * 100}%`;

  // After polls close the current figure is the final one, so label it as the election.
  const nowLabel = pollsOpen ? (time ? `${strings.now} (${time})` : strings.now) : strings.final;

  const legendSwatch = "inline-block h-2.5 w-4 shrink-0";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-body-xs text-txt-black-700 md:text-body-sm">
        <span className="flex items-center gap-1.5">
          <span className={legendSwatch} style={{ background: nowColor }} />
          {nowLabel}
        </span>
        {hasProjection && (
          <span className="flex items-center gap-1.5">
            <span className={legendSwatch} style={{ background: hatchFill(nowColor), boxShadow: `inset 0 0 0 1px ${nowColor}` }} />
            {strings.projected}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-0.5" style={{ background: benchmarkColor }} />
          {strings.benchmark}
        </span>
      </div>

      <ul className="gap-x-8 md:columns-2 lg:columns-3">
        {names.map((name) => {
          const s = seats[name];
          if (!s) {
            return (
              <li key={name} className="flex h-7 break-inside-avoid items-center gap-2 text-body-xs text-txt-black-disabled">
                <span className="w-32 shrink-0 truncate">{name}</span>
                <span className="flex h-3 grow items-center rounded-sm bg-bg-washed px-1.5 text-[10px] leading-none">
                  {strings.uncontested}
                </span>
                <span className="w-11 shrink-0" />
              </li>
            );
          }
          const end = hasProjection ? (s.projected as number) : s.current;
          const bench = s[benchmarkKey];
          const tipRows = [
            { label: nowLabel, value: s.current, swatch: { background: nowColor } },
            ...(hasProjection
              ? [{ label: strings.projected, value: s.projected as number, swatch: { background: hatchFill(nowColor), boxShadow: `inset 0 0 0 1px ${nowColor}` } }]
              : []),
            ...(bench != null ? [{ label: strings.benchmark, value: bench, swatch: { background: benchmarkColor } }] : []),
          ];
          return (
            <li
              key={name}
              data-seat-row
              onMouseEnter={() => setActive(name)}
              onMouseLeave={() => setActive(null)}
              onClick={() => setActive(active === name ? null : name)}
              className="relative flex h-7 cursor-default break-inside-avoid items-center gap-2 text-body-xs"
            >
              {active === name && (
                <div className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 whitespace-nowrap rounded-md px-2.5 py-2 shadow-lg"
                  style={{ background: "rgba(0, 0, 0, 0.8)", color: "#fff" }}>
                  <div className="mb-1 font-semibold">{name}</div>
                  <div className="grid grid-cols-[auto_auto_auto] items-center gap-x-2 gap-y-1">
                    {tipRows.map((row) => (
                      <Fragment key={row.label}>
                        <span className="inline-block h-2.5 w-2.5" style={{ ...row.swatch, border: "1px solid #fff" }} />
                        <span>{row.label}:</span>
                        <span className="text-right tabular-nums">{pct(row.value)}</span>
                      </Fragment>
                    ))}
                  </div>
                </div>
              )}
              <span className="w-32 shrink-0 truncate text-txt-black-700">{name}</span>
              <span className="relative h-3 grow rounded-sm bg-bg-washed">
                {hasProjection && (
                  <span
                    className="absolute inset-y-0 left-0"
                    style={{ width: w(s.projected as number), background: hatchFill(nowColor), boxShadow: `inset 0 0 0 1px ${nowColor}` }}
                  />
                )}
                <span className="absolute inset-y-0 left-0" style={{ width: w(s.current), background: nowColor }} />
                {bench != null && (
                  <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2" style={{ left: w(bench), background: benchmarkColor }} />
                )}
              </span>
              <span className="w-11 shrink-0 text-right font-medium tabular-nums" style={{ color: nowColor }}>
                {pct(end)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
