import { NextResponse } from "next/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apiUsageLogs, users, xpEvents } from "@/db/schema";
import {
  getCurrentUser,
  isGoogleOAuthConfigured,
  isUnauthorizedError,
} from "@/lib/auth";
import { isValidAvatarValue } from "@/lib/avatars";
import { GEMINI_VOICES } from "@/lib/gemini";
import { levelFromXp } from "@/lib/progress";
import { safeErrorMessage, serializePublicUser } from "@/lib/security";
import {
  computeCreditStatus,
  getFallbackSpendUsd,
  resolveUserCreditLimitUsd,
} from "@/lib/usage";

const ALLOWED_VOICE_IDS = new Set<string>(GEMINI_VOICES.map((v) => v.id));

const PatchProfileSchema = z.object({
  uiLanguage: z.enum(["ja", "en"]).optional(),
  showFurigana: z.boolean().optional(),
  defaultRegister: z.enum(["tameguchi", "teineigo", "keigo"]).optional(),
  ttsVoice: z
    .string()
    .trim()
    .refine((v) => ALLOWED_VOICE_IDS.has(v), "Invalid TTS voice")
    .optional(),
  partnerVoice: z
    .string()
    .trim()
    .refine((v) => ALLOWED_VOICE_IDS.has(v), "Invalid partner voice")
    .optional(),
  pregenerateAudio: z.boolean().optional(),
  avatarUrl: z
    .string()
    .refine((v) => isValidAvatarValue(v), "Invalid Japanese avatar")
    .optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const heatmapSince = new Date(Date.now() - 371 * 24 * 60 * 60 * 1000);
    const dayBucket = sql<string>`to_char(${xpEvents.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

    const [recentEvents, usageRows, heatmapRows] = await Promise.all([
      db
        .select()
        .from(xpEvents)
        .where(eq(xpEvents.userId, user.id))
        .orderBy(desc(xpEvents.createdAt))
        .limit(20),
      db
        .select()
        .from(apiUsageLogs)
        .where(eq(apiUsageLogs.userId, user.id)),
      db
        .select({
          date: dayBucket,
          xp: sql<number>`coalesce(sum(${xpEvents.amount}), 0)`,
          count: sql<number>`count(*)`,
        })
        .from(xpEvents)
        .where(
          and(
            eq(xpEvents.userId, user.id),
            gte(xpEvents.createdAt, heatmapSince)
          )
        )
        .groupBy(dayBucket),
    ]);

    const activityHeatmap = heatmapRows.map((row) => ({
      date: String(row.date),
      xp: Number(row.xp ?? 0),
      count: Number(row.count ?? 0),
    }));

    const byModelMap = new Map<
      string,
      {
        model: string;
        requests: number;
        inputTokens: number;
        outputTokens: number;
        costUsd: number;
      }
    >();

    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalTokens = 0;
    let totalCostUsd = 0;

    for (const row of usageRows) {
      totalInputTokens += row.inputTokens;
      totalOutputTokens += row.outputTokens;
      totalTokens += row.totalTokens;
      totalCostUsd += row.estimatedCostUsd;

      const prev = byModelMap.get(row.model) ?? {
        model: row.model,
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
      };
      prev.requests += 1;
      prev.inputTokens += row.inputTokens;
      prev.outputTokens += row.outputTokens;
      prev.costUsd += row.estimatedCostUsd;
      byModelMap.set(row.model, prev);
    }

    const fallbackSpendUsd = await getFallbackSpendUsd(user.id);
    const effectiveTotalCostUsd = totalCostUsd + fallbackSpendUsd;
    const creditStatus = computeCreditStatus(
      effectiveTotalCostUsd,
      resolveUserCreditLimitUsd(user.creditLimitUsd)
    );

    const usageSummary = {
      totalRequests: usageRows.length,
      totalInputTokens,
      totalOutputTokens,
      totalTokens,
      totalCostUsd: effectiveTotalCostUsd,
      creditLimitUsd: creditStatus.limitUsd,
      remainingCreditUsd: creditStatus.remainingUsd,
      creditUsedPct: creditStatus.usedPct,
      creditLimitReached: creditStatus.limitReached,
      byModel: Array.from(byModelMap.values()).sort(
        (a, b) => b.costUsd - a.costUsd
      ),
    };

    return NextResponse.json({
      user: serializePublicUser(user),
      levelInfo: levelFromXp(user.xp),
      googleOAuthEnabled: isGoogleOAuthConfigured(),
      recentEvents,
      activityHeatmap,
      usageSummary,
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load profile") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = PatchProfileSchema.parse(await req.json());

    const [updated] = await db
      .update(users)
      .set({
        ...(body.uiLanguage !== undefined ? { uiLanguage: body.uiLanguage } : {}),
        ...(body.showFurigana !== undefined ? { showFurigana: body.showFurigana } : {}),
        ...(body.defaultRegister !== undefined
          ? { defaultRegister: body.defaultRegister }
          : {}),
        ...(body.ttsVoice !== undefined ? { ttsVoice: body.ttsVoice } : {}),
        ...(body.partnerVoice !== undefined
          ? { partnerVoice: body.partnerVoice }
          : {}),
        ...(body.pregenerateAudio !== undefined
          ? { pregenerateAudio: body.pregenerateAudio }
          : {}),
        ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
      })
      .where(eq(users.id, user.id))
      .returning();

    return NextResponse.json({
      user: serializePublicUser(updated),
      levelInfo: levelFromXp(updated.xp),
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to update profile") },
      { status: 400 }
    );
  }
}
