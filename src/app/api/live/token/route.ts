import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { createLiveEphemeralToken } from "@/lib/gemini";
import {
  buildLiveSystemInstruction,
  LIVE_TOPICS,
  LIVE_VOICES,
} from "@/lib/live-topics";
import { setEphemeralJson } from "@/lib/redis";
import { CURATED_SCENARIOS } from "@/lib/scenarios";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
  LIVE_SESSION_RESERVE_USD,
  recordFixedCostUsage,
} from "@/lib/usage";

const VALID_VOICE_IDS = new Set<string>(LIVE_VOICES.map((v) => v.id));
const VALID_REGISTERS = new Set(["tameguchi", "teineigo", "keigo"]);

const LiveTokenRequestSchema = z.object({
  topicId: z.string().trim().max(100).optional(),
  scenarioId: z.string().trim().max(100).optional(),
  register: z.string().trim().max(30).optional(),
  voice: z.string().trim().max(60).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "live-token",
      limit: 3,
      windowSeconds: 10 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const raw = await req.json().catch(() => ({}));
    const body = LiveTokenRequestSchema.parse(raw);

    let title: string;
    let partnerRole: string;
    let setting: string;
    let userGoal: string;
    let defaultRegister: string;
    let activityVoice: string;

    if (body.scenarioId) {
      const scenario = CURATED_SCENARIOS.find((s) => s.id === body.scenarioId);
      if (!scenario) {
        return NextResponse.json(
          { error: "シナリオが見つかりませんでした。" },
          { status: 404 }
        );
      }
      title = scenario.title;
      partnerRole = scenario.partnerRole;
      setting = scenario.setting;
      userGoal = scenario.userGoal;
      defaultRegister = scenario.register;
      activityVoice = scenario.voice;
    } else {
      const topic =
        LIVE_TOPICS.find((t) => t.id === body.topicId) ?? LIVE_TOPICS[0];
      title = topic.title;
      partnerRole = topic.partnerRole;
      setting = topic.setting;
      userGoal = topic.userGoal;
      defaultRegister = topic.defaultRegister;
      activityVoice = topic.voice;
    }

    const register =
      body.register && VALID_REGISTERS.has(body.register)
        ? body.register
        : defaultRegister || user?.defaultRegister || "teineigo";

    const candidateVoice = body.voice || activityVoice || "Aoede";
    const voiceName = VALID_VOICE_IDS.has(candidateVoice)
      ? candidateVoice
      : "Aoede";

    const systemInstruction = buildLiveSystemInstruction({
      title,
      partnerRole,
      setting,
      userGoal,
      register,
    });

    const minted = await createLiveEphemeralToken({
      systemInstruction,
      voiceName,
    });

    const liveSessionId = crypto.randomUUID();
    const resolvedTopicId = body.scenarioId || body.topicId || LIVE_TOPICS[0].id;
    const startedAtMs = Date.now();
    await setEphemeralJson(
      `live:session:v1:${liveSessionId}`,
      {
        userId: user.id,
        topicId: resolvedTopicId,
        title,
        partnerRole,
        setting,
        userGoal,
        register,
        reservedCostUsd: LIVE_SESSION_RESERVE_USD,
        startedAtMs,
        createdAt: new Date(startedAtMs).toISOString(),
      },
      10 * 60
    );

    // Record an upfront minimum session reserve so closing the tab without
    // calling /api/live/finish cannot bypass per-user credit limits.
    await recordFixedCostUsage({
      userId: user.id,
      model: minted.model,
      operation: "live_session_reserve",
      costUsd: LIVE_SESSION_RESERVE_USD,
    });

    return NextResponse.json({
      liveSessionId,
      token: minted.token,
      model: minted.model,
      voiceName: minted.voiceName,
      expireTime: minted.expireTime,
      sessionMeta: {
        title,
        partnerRole,
        setting,
        userGoal,
        register,
      },
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      {
        error: safeErrorMessage(
          err,
          "ライブ会話の接続準備に失敗しました。"
        ),
      },
      { status: err instanceof z.ZodError ? 400 : 500 }
    );
  }
}
