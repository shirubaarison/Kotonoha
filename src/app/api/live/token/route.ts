import { NextResponse } from "next/server";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { createLiveEphemeralToken } from "@/lib/gemini";
import {
  buildLiveSystemInstruction,
  LIVE_TOPICS,
  LIVE_VOICES,
} from "@/lib/live-topics";
import { CURATED_SCENARIOS } from "@/lib/scenarios";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const VALID_VOICE_IDS = new Set<string>(LIVE_VOICES.map((v) => v.id));
const VALID_REGISTERS = new Set(["tameguchi", "teineigo", "keigo"]);

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      topicId?: string;
      scenarioId?: string;
      register?: string;
      voice?: string;
    };

    const user = await getCurrentUser();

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

    return NextResponse.json({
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
    const message =
      err instanceof Error
        ? err.message
        : "ライブ会話の接続準備に失敗しました。";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
