"use client";

import { useMemo, useState } from "react";
import { Flame } from "lucide-react";
import {
  buildHeatmapGrid,
  type DailyActivity,
  type HeatmapCell,
} from "@/lib/heatmap";
import type { UiLanguage } from "@/lib/i18n";

const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const LEVEL_STYLES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "var(--surface-muted)",
  1: "color-mix(in srgb, var(--brand) 25%, var(--surface-muted))",
  2: "color-mix(in srgb, var(--brand) 50%, var(--surface-muted))",
  3: "color-mix(in srgb, var(--brand) 75%, var(--surface-muted))",
  4: "var(--brand)",
};

export function StreakHeatmap({
  activities,
  streakDays,
  uiLanguage,
}: {
  activities: DailyActivity[];
  streakDays: number;
  uiLanguage: UiLanguage;
}) {
  const isJa = uiLanguage === "ja";
  const [weeks, setWeeks] = useState<26 | 52>(26);
  const [hovered, setHovered] = useState<HeatmapCell | null>(null);

  const grid = useMemo(
    () => buildHeatmapGrid(activities, weeks),
    [activities, weeks]
  );

  const effectiveStreak = Math.max(streakDays, grid.currentStreak);
  const effectiveBest = Math.max(grid.longestStreak, effectiveStreak);

  function formatCellSummary(cell: HeatmapCell): string {
    if (isJa) {
      return cell.xp > 0
        ? `${cell.date}・${cell.xp} XP（${cell.count}件の学習）`
        : `${cell.date}・学習記録なし`;
    }
    return cell.xp > 0
      ? `${cell.date} · ${cell.xp} XP (${cell.count} ${cell.count === 1 ? "activity" : "activities"})`
      : `${cell.date} · No activity`;
  }

  return (
    <section className="washi-card space-y-3.5 rounded-2xl p-5">
      {/* Header + Range Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--brand)" }}
            aria-hidden="true"
          />
          <h2 className="font-jp-serif text-base font-bold">
            {isJa ? "学習ストリーク・活動ヒートマップ" : "Study Streak & Activity"}
          </h2>
        </div>

        <div
          className="inline-flex items-center rounded-full border p-0.5 text-[11px] font-semibold"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
          role="group"
          aria-label={isJa ? "表示期間" : "Heatmap range"}
        >
          {(
            [
              { w: 26 as const, label: isJa ? "6ヶ月" : "6M" },
              { w: 52 as const, label: isJa ? "1年" : "1Y" },
            ] as const
          ).map((opt) => {
            const active = weeks === opt.w;
            return (
              <button
                key={opt.w}
                type="button"
                aria-pressed={active}
                onClick={() => setWeeks(opt.w)}
                className="rounded-full px-2.5 py-0.5 transition-colors"
                style={{
                  backgroundColor: active ? "var(--brand)" : "transparent",
                  color: active ? "var(--brand-text)" : "var(--text-muted)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary Pills */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        {[
          {
            label: isJa ? "現在の連続記録" : "Current Streak",
            value: isJa ? `${effectiveStreak}日` : `${effectiveStreak}d`,
          },
          {
            label: isJa ? "最長連続記録" : "Longest Streak",
            value: isJa ? `${effectiveBest}日` : `${effectiveBest}d`,
          },
          {
            label: isJa ? "活動日数" : "Active Days",
            value: isJa ? `${grid.activeDays}日` : `${grid.activeDays}d`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
            }}
          >
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {item.label}
            </div>
            <div className="font-jp-serif mt-0.5 text-sm font-bold tabular-nums sm:text-base">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Heatmap Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1">
          {/* Month labels row */}
          <div className="flex items-center pl-7 text-[10px]" style={{ color: "var(--text-muted)" }}>
            <div
              className="grid gap-[3px]"
              style={{
                gridTemplateColumns: `repeat(${grid.columns.length}, 12px)`,
              }}
            >
              {grid.columns.map((_, colIdx) => {
                const match = grid.monthLabels.find((m) => m.colIndex === colIdx);
                return (
                  <span key={colIdx} className="overflow-visible whitespace-nowrap">
                    {match
                      ? isJa
                        ? `${match.month + 1}月`
                        : EN_MONTHS[match.month]
                      : ""}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Weekday labels + 7-row squares */}
          <div className="flex gap-1.5">
            <div
              className="grid w-5 shrink-0 grid-rows-7 gap-[3px] text-[9px] leading-[12px]"
              style={{ color: "var(--text-muted)" }}
              aria-hidden="true"
            >
              <span></span>
              <span>{isJa ? "月" : "Mon"}</span>
              <span></span>
              <span>{isJa ? "水" : "Wed"}</span>
              <span></span>
              <span>{isJa ? "金" : "Fri"}</span>
              <span></span>
            </div>

            <div
              className="grid gap-[3px]"
              style={{
                gridTemplateColumns: `repeat(${grid.columns.length}, 12px)`,
              }}
              role="grid"
              aria-label={isJa ? "日別の学習ヒートマップ" : "Daily study heatmap"}
            >
              {grid.columns.map((col, colIdx) => (
                <div key={colIdx} className="grid grid-rows-7 gap-[3px]">
                  {col.map((cell) => {
                    if (cell.isFuture) {
                      return (
                        <span
                          key={cell.date}
                          className="h-[12px] w-[12px]"
                          aria-hidden="true"
                        />
                      );
                    }
                    const summary = formatCellSummary(cell);
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        title={summary}
                        aria-label={summary}
                        onMouseEnter={() => setHovered(cell)}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered(cell)}
                        onBlur={() => setHovered(null)}
                        className={`!min-h-0 h-[12px] w-[12px] rounded-[3px] transition-transform hover:scale-125 focus:outline-none focus:ring-1 focus:ring-[var(--brand)] ${
                          cell.isToday ? "ring-1 ring-[var(--text)]/50" : ""
                        }`}
                        style={{
                          backgroundColor: LEVEL_STYLES[cell.level],
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Hovered Day Details + Legend */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{ color: "var(--text-muted)" }}
      >
        <span className="min-h-[1rem] tabular-nums">
          {hovered
            ? formatCellSummary(hovered)
            : isJa
              ? `期間合計: ${grid.totalXp.toLocaleString()} XP`
              : `Period total: ${grid.totalXp.toLocaleString()} XP`}
        </span>

        <div className="flex items-center gap-1" aria-hidden="true">
          <span>{isJa ? "少" : "Less"}</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className="inline-block h-[11px] w-[11px] rounded-[2.5px]"
              style={{ backgroundColor: LEVEL_STYLES[lvl] }}
            />
          ))}
          <span>{isJa ? "多" : "More"}</span>
        </div>
      </div>
    </section>
  );
}
