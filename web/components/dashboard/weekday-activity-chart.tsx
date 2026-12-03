"use client";

import { T } from "@/components/locale-provider";
import type { WeekdayActivity } from "@/types";

interface Props { data: WeekdayActivity[] }

const CHART_H = 100;

export function WeekdayActivityChart({ data }: Props) {
  const total  = data.reduce((s, d) => s + d.count, 0);
  const maxVal = Math.max(...data.map((d) => d.count), 1);
  const peakDay = data.reduce((best, d, i) => d.count > data[best].count ? i : best, 0);

  if (total === 0) return (
    <div className="db-panel h-full flex flex-col">
      <h2 className="db-panel-title mb-4"><T>Best Day to Apply</T></h2>
      <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
        Add applications to see your most productive days.
      </div>
    </div>
  );

  return (
    <div className="db-panel h-full flex flex-col">
      <div className="flex items-start justify-between mb-5">
        <div>
          <h2 className="db-panel-title"><T>Best Day to Apply</T></h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Most active: <span className="font-semibold text-[#99462a] dark:text-[#ccff00]">{data[peakDay]?.day}</span>
            {" "}({data[peakDay]?.count} app{data[peakDay]?.count !== 1 ? "s" : ""})
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold"><T>Total</T> {total}</span>
        </div>
      </div>

      <div className="flex items-end gap-1.5 flex-1">
        {data.map((item, i) => {
          const barH = Math.max(Math.round((item.count / maxVal) * CHART_H * 0.92), item.count > 0 ? 6 : 2);
          const isPeak = i === peakDay && item.count > 0;
          return (
            <div key={item.day} className="flex-1 flex flex-col items-center gap-1.5 group">
              <div className="relative w-full flex justify-center">
                <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-foreground text-[10px] whitespace-nowrap">
                  {item.count} app{item.count !== 1 ? "s" : ""}
                </span>
                <svg width="100%" height={barH} aria-hidden="true" className="rounded-t-md overflow-hidden">
                  <rect
                    x="0" y="0" width="100%" height={barH}
                    className={isPeak
                      ? "fill-[#99462a] dark:fill-[#ccff00]"
                      : "fill-[#dbc1b9] dark:fill-white/20"}
                  />
                </svg>
              </div>
              <span className="text-[10px] text-muted-foreground font-semibold uppercase">{item.day}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
