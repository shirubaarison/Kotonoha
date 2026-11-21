import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, xpEvents } from "@/db/schema";

export function levelFromXp(xp: number) {
  const safeXp = Math.max(0, xp);
  const level = Math.floor(safeXp / 100) + 1;
  const currentLevelXp = safeXp % 100;
  const nextLevelXp = 100;
  const pct = Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100));
  return { level, currentLevelXp, nextLevelXp, pct };
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getYesterdayIsoDate(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export async function awardXp(opts: {
  userId: string;
  kind: "write" | "recall" | "roleplay_turn" | "roleplay_finish" | "srs_review";
  amount: number;
  label: string;
  charsAdded?: number;
  entriesAdded?: number;
  roleplayTurnsAdded?: number;
  srsReviewsAdded?: number;
}) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, opts.userId))
    .limit(1);

  if (!user) return null;

  const today = getTodayIsoDate();
  const yesterday = getYesterdayIsoDate();

  let nextStreak = user.streakDays;
  if (user.lastActiveDate === today) {
    nextStreak = Math.max(1, user.streakDays);
  } else if (user.lastActiveDate === yesterday) {
    nextStreak = user.streakDays + 1;
  } else {
    nextStreak = 1;
  }

  const [updated] = await db
    .update(users)
    .set({
      xp: sql`${users.xp} + ${opts.amount}`,
      streakDays: nextStreak,
      lastActiveDate: today,
      totalCharsWritten: sql`${users.totalCharsWritten} + ${opts.charsAdded ?? 0}`,
      totalEntries: sql`${users.totalEntries} + ${opts.entriesAdded ?? 0}`,
      totalRoleplayTurns: sql`${users.totalRoleplayTurns} + ${opts.roleplayTurnsAdded ?? 0}`,
      totalSrsReviews: sql`${users.totalSrsReviews} + ${opts.srsReviewsAdded ?? 0}`,
    })
    .where(eq(users.id, opts.userId))
    .returning();

  await db.insert(xpEvents).values({
    userId: opts.userId,
    kind: opts.kind,
    amount: opts.amount,
    label: opts.label,
  });

  return updated;
}
