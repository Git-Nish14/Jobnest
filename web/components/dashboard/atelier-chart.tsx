"use client";

import { T } from "@/components/locale-provider";
import { useState, useEffect, useRef, useId } from "react";
import type { DailyTrend, WeeklyTrend, MonthlyTrend } from "@/types";

interface AtelierChartProps {
  dailyData:   DailyTrend[];
  weeklyData:  WeeklyTrend[];
  monthlyData: MonthlyTrend[];
}

type Granularity = "D" | "W" | "M";

const CHART_HEIGHT = 200;

// How many bars to show per granularity (window selector options)
const WINDOWS: Record<Granularity, { label: string; count: number }[]> = {
  D: [{ label: "14d", count: 14 }, { label: "30d", count: 30 }],
  W: [{ label: "8w",  count: 8  }, { label: "12w", count: 12 }, { label: "24w", count: 24 }],
  M: [{ label: "All", count: 999 }],
};

function getLabel(gran: Granularity, item: DailyTrend | WeeklyTrend | MonthlyTrend): string {
  if (gran === "D") return (item as DailyTrend).date;
  if (gran === "W") return (item as WeeklyTrend).week;
  return (item as MonthlyTrend).month;
}

export function AtelierChart({ dailyData, weeklyData, monthlyData }: AtelierChartProps) {
  const chartId = useId();
  const [gran, setGran]     = useState<Granularity>("W");
  const [window_, setWindow] = useState<number>(8);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  // Clear active tooltip when clicking/tapping outside the chart
  useEffect(() => {
    if (activeIdx === null) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (chartRef.current && !chartRef.current.contains(e.target as Node)) {
        setActiveIdx(null);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [activeIdx]);

  // When switching granularity, reset window to first option for that mode
  const switchGran = (g: Granularity) => {
    setGran(g);
    setWindow(WINDOWS[g][0].count);
    setActiveIdx(null);
  };

  const allData: (DailyTrend | WeeklyTrend | MonthlyTrend)[] =
    gran === "D" ? dailyData : gran === "W" ? weeklyData : monthlyData;

  const visible  = allData.slice(-Math.min(window_, allData.length));
  const maxCount = Math.max(...visible.map((d) => d.count), 1);
  const peakIdx  = visible.reduce((best, d, i) => (d.count > visible[best].count ? i : best), 0);

  // Show abbreviated x-axis labels when many bars are visible
  const showEvery = visible.length > 20 ? 5 : visible.length > 12 ? 3 : 1;

  return (
    <div className="db-panel h-full flex flex-col">
      {/* Header — stacks vertically on mobile, row on sm+ */}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center mb-6 sm:mb-8">
        <h2 className="db-panel-title leading-tight"><T>Application Velocity</T></h2>
        <div className="flex items-center gap-1 flex-wrap">
          {/* Granularity toggle: D / W / M */}
          <div className="flex items-center gap-0.5 rounded-full bg-muted p-0.5 mr-1">
            {(["D", "W", "M"] as Granularity[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => switchGran(g)}
                aria-pressed={gran === g}
                aria-label={g === "D" ? "Daily applications" : g === "W" ? "Weekly applications" : "Monthly applications"}
                className={
                  gran === g
                    ? "px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#99462a] text-white dark:bg-[#ccff00] dark:text-black transition-colors"
                    : "px-2.5 py-1 rounded-full text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                }
              >
                {g}
              </button>
            ))}
          </div>
          {/* Window size — only show when more than one option */}
          {WINDOWS[gran].length > 1 && WINDOWS[gran].map(({ label, count }) => (
            <button
              key={count}
              type="button"
              onClick={() => setWindow(count)}
              aria-pressed={window_ === count}
              className={
                window_ === count
                  ? "px-2.5 py-1 rounded-full text-[11px] font-semibold bg-foreground/10 text-foreground transition-colors"
                  : "px-2.5 py-1 rounded-full text-[11px] font-semibold text-muted-foreground hover:bg-muted transition-colors"
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visible.length > 0 ? (
        <>
          <div className="db-chart-area" ref={chartRef}>
            {visible.map((item, i) => {
              const barPx = Math.max(Math.round((item.count / maxCount) * CHART_HEIGHT * 0.92), item.count > 0 ? 6 : 2);
              const isHighlight = i === peakIdx && item.count > 0;
              const isActive = activeIdx === i;
              return (
                <button
                  key={i}
                  type="button"
                  className="flex-1 relative group cursor-pointer"
                  aria-label={`${getLabel(gran, item)}: ${item.count} applications`}
                  aria-describedby={isActive ? `${chartId}-${i}` : undefined}
                  onFocus={() => setActiveIdx(i)}
                  onBlur={() => setActiveIdx(null)}
                  onMouseEnter={() => setActiveIdx(i)}
                  onMouseLeave={() => setActiveIdx(null)}
                  onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setActiveIdx(null); } }}
                  onClick={() => setActiveIdx(isActive ? null : i)}
                >
                  <span id={`${chartId}-${i}`} role="tooltip" hidden={!isActive} className="absolute bottom-full left-1/2 -translate-x-1/2 bg-foreground text-background text-[10px] px-2 py-1 rounded whitespace-nowrap z-10">
                    {item.count} app{item.count !== 1 ? "s" : ""}
                  </span>
                  <svg width="100%" height={barPx} aria-hidden="true" className="overflow-visible">
                    <rect
                      x="0" y="0" width="100%" height={barPx} rx="4"
                      className={isHighlight ? "fill-[#99462a] dark:fill-[#ccff00]" : "fill-[#dbc1b9] dark:fill-white/20"}
                    />
                  </svg>
                </button>
              );
            })}
          </div>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer"><T>View chart data</T></summary>
            <table className="mt-2 w-full text-left"><caption className="sr-only">Application velocity data</caption>
              <thead><tr><th scope="col"><T>Period</T></th><th scope="col"><T>Applications</T></th></tr></thead>
              <tbody>{visible.map((item, i) => <tr key={i}><th scope="row">{getLabel(gran, item)}</th><td>{item.count}</td></tr>)}</tbody>
            </table>
          </details>

          <div className="flex justify-between mt-3 px-1">
            {visible.map((item, i) => (
              <span
                key={i}
                className="flex-1 text-center text-[10px] text-muted-foreground uppercase font-semibold truncate"
              >
                {i % showEvery === 0 ? getLabel(gran, item) : ""}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
          No applications tracked yet — start adding!
        </div>
      )}
    </div>
  );
}
