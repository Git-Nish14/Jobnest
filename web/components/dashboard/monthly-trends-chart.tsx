"use client";

import { T } from "@/components/locale-provider";
import type { MonthlyTrend } from "@/types";

interface Props { data: MonthlyTrend[] }

const CHART_H = 160;

const SERIES = [
  { key: "count",      label: "Applied",   fill: "fill-amber-500  dark:fill-amber-400",         opacity: "opacity-90" },
  { key: "rejections", label: "Rejected",  fill: "fill-red-500    dark:fill-red-400",            opacity: "opacity-85" },
  { key: "offers",     label: "Offers",    fill: "fill-emerald-500 dark:fill-emerald-400",       opacity: "opacity-90" },
] as const;

export function MonthlyTrendsChart({ data }: Props) {
  if (!data.length) return null;

  const maxVal = Math.max(...data.flatMap((d) => [d.count, d.rejections, d.offers]), 1);
  const barW   = 8;  // px per individual bar inside each month group
  const gap    = 2;  // px between bars in a group
  const groupW = SERIES.length * barW + (SERIES.length - 1) * gap;

  const svgW = data.length * (groupW + 12); // 12px gap between month groups

  return (
    <div className="db-panel h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h2 className="db-panel-title"><T>Monthly Breakdown</T></h2>
        <div className="flex items-center gap-3">
          {/* Legend — always visible */}
          <div className="hidden sm:flex items-center gap-4">
            {SERIES.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <svg width="10" height="10" aria-hidden="true">
                  <rect x="0" y="0" width="10" height="10" rx="2" className={s.fill} />
                </svg>
                <span className="text-[10px] text-muted-foreground font-medium">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto">
        <svg
          width={Math.max(svgW, 320)}
          height={CHART_H + 24}
          aria-label="Monthly application trends"
          role="img"
          className="w-full"
          viewBox={`0 0 ${Math.max(svgW, 320)} ${CHART_H + 24}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {data.map((month, gi) => {
            const groupX = gi * (groupW + 12) + 6;
            return (
              <g key={gi}>
                {SERIES.map((s, si) => {
                  const val  = month[s.key] as number;
                  const barH = Math.max(Math.round((val / maxVal) * CHART_H * 0.92), val > 0 ? 4 : 0);
                  const x    = groupX + si * (barW + gap);
                  const y    = CHART_H - barH;
                  return (
                    <g key={s.key} className="group">
                      <title>{`${month.month} — ${s.label}: ${val}`}</title>
                      <rect
                        x={x} y={y} width={barW} height={barH}
                        rx="2"
                        className={`${s.fill} ${s.opacity} transition-opacity hover:opacity-100`}
                      />
                    </g>
                  );
                })}
                {/* Month label */}
                <text
                  x={groupX + groupW / 2}
                  y={CHART_H + 16}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[9px] font-semibold uppercase tracking-wide"
                  fontSize="9"
                >
                  {month.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer"><T>View chart data</T></summary>
        <table className="mt-2 w-full text-left"><caption className="sr-only">Monthly application trends</caption>
          <thead><tr><th scope="col"><T>Month</T></th><th scope="col"><T>Applied</T></th><th scope="col"><T>Rejected</T></th><th scope="col"><T>Offers</T></th></tr></thead>
          <tbody>{data.map(month => <tr key={month.month}><th scope="row">{month.month}</th><td>{month.count}</td><td>{month.rejections}</td><td>{month.offers}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
