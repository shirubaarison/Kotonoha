export interface DailyActivity {
  date: string; // YYYY-MM-DD (UTC)
  xp: number;
  count: number;
}

export interface HeatmapCell {
  date: string;
  xp: number;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isToday: boolean;
}

export interface HeatmapGrid {
  columns: HeatmapCell[][];
  monthLabels: Array<{ colIndex: number; month: number }>;
  activeDays: number;
  longestStreak: number;
  currentStreak: number;
  totalXp: number;
}

export function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeIntensityLevel(xp: number): 0 | 1 | 2 | 3 | 4 {
  if (xp <= 0) return 0;
  if (xp < 30) return 1;
  if (xp < 80) return 2;
  if (xp < 160) return 3;
  return 4;
}

/**
 * Builds a Sun–Sat column-major streak heatmap grid ending on the current week,
 * along with active-day count, current streak, and longest streak within range.
 */
export function buildHeatmapGrid(
  activities: DailyActivity[],
  weeks: number = 26,
  today: Date = new Date()
): HeatmapGrid {
  const safeWeeks = Math.max(4, Math.min(53, Math.floor(weeks)));
  const byDate = new Map<string, DailyActivity>();
  for (const item of activities) {
    if (!item.date) continue;
    const prev = byDate.get(item.date);
    if (prev) {
      byDate.set(item.date, {
        date: item.date,
        xp: prev.xp + item.xp,
        count: prev.count + item.count,
      });
    } else {
      byDate.set(item.date, { ...item });
    }
  }

  // Anchor to UTC midnight today
  const todayUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );
  const todayStr = formatUtcDate(todayUtc);
  const todayDow = todayUtc.getUTCDay(); // 0 = Sun .. 6 = Sat

  // Start on the Sunday (safeWeeks - 1) weeks before this week's Sunday
  const startUtc = new Date(todayUtc);
  startUtc.setUTCDate(startUtc.getUTCDate() - todayDow - (safeWeeks - 1) * 7);

  const columns: HeatmapCell[][] = [];
  const monthLabels: Array<{ colIndex: number; month: number }> = [];
  let lastMonth = -1;

  let activeDays = 0;
  let totalXp = 0;
  let longestStreak = 0;
  let runningStreak = 0;

  const cursor = new Date(startUtc);

  for (let w = 0; w < safeWeeks; w++) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const dateStr = formatUtcDate(cursor);
      const isFuture = cursor.getTime() > todayUtc.getTime();
      const isToday = dateStr === todayStr;

      if (d === 0 && !isFuture) {
        const m = cursor.getUTCMonth();
        if (m !== lastMonth) {
          monthLabels.push({ colIndex: w, month: m });
          lastMonth = m;
        }
      }

      const entry = !isFuture ? byDate.get(dateStr) : undefined;
      const xp = entry?.xp ?? 0;
      const count = entry?.count ?? 0;
      const level = computeIntensityLevel(xp);

      if (!isFuture) {
        if (xp > 0 || count > 0) {
          activeDays += 1;
          totalXp += xp;
          runningStreak += 1;
          if (runningStreak > longestStreak) {
            longestStreak = runningStreak;
          }
        } else {
          runningStreak = 0;
        }
      }

      col.push({
        date: dateStr,
        xp,
        count,
        level,
        isFuture,
        isToday,
      });

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    columns.push(col);
  }

  // Compute current streak walking backwards from today (or yesterday if today has no activity yet)
  let currentStreak = 0;
  const probe = new Date(todayUtc);
  const hasToday = (byDate.get(todayStr)?.xp ?? 0) > 0 || (byDate.get(todayStr)?.count ?? 0) > 0;
  if (!hasToday) {
    probe.setUTCDate(probe.getUTCDate() - 1);
  }
  while (probe.getTime() >= startUtc.getTime()) {
    const k = formatUtcDate(probe);
    const entry = byDate.get(k);
    if (entry && (entry.xp > 0 || entry.count > 0)) {
      currentStreak += 1;
      probe.setUTCDate(probe.getUTCDate() - 1);
    } else {
      break;
    }
  }

  return {
    columns,
    monthLabels,
    activeDays,
    longestStreak,
    currentStreak,
    totalXp,
  };
}
