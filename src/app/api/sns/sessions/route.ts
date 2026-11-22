import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleplaySessions, type RoleplayMessage } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { safeErrorMessage } from "@/lib/security";
import { SNS_SCENARIOS } from "@/lib/sns-scenarios";

const SNS_SCENARIO_IDS = SNS_SCENARIOS.map((s) => s.id);

const CreateSnsSessionSchema = z.object({
  scenarioId: z.string().trim().min(1).max(100),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const sessions = await db
      .select()
      .from(roleplaySessions)
      .where(
        and(
          eq(roleplaySessions.userId, user.id),
          inArray(roleplaySessions.scenarioId, SNS_SCENARIO_IDS)
        )
      )
      .orderBy(desc(roleplaySessions.createdAt))
      .limit(100);

    return NextResponse.json({ sessions });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "LINEチャット履歴の取得に失敗しました。") },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const { scenarioId } = CreateSnsSessionSchema.parse(await req.json());
    const scenario = SNS_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) {
      return NextResponse.json(
        { error: "SNSシナリオが見つかりませんでした。" },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const initialMessages: RoleplayMessage[] = scenario.openingBubbles.map(
      (text) => ({
        role: "partner",
        text,
        createdAt: now,
      })
    );

    const [session] = await db
      .insert(roleplaySessions)
      .values({
        userId: user.id,
        scenarioId: scenario.id,
        language: "ja",
        register: scenario.register,
        title: scenario.title,
        partnerRole: `${scenario.partnerName}（${scenario.partnerRole}）`,
        setting: scenario.setting,
        userGoal: scenario.userGoal,
        messages: initialMessages,
      })
      .returning();

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "LINEチャットの開始に失敗しました。") },
      { status: 400 }
    );
  }
}
