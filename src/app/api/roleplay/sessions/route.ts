import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleplaySessions, type RoleplayMessage } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { CURATED_SCENARIOS } from "@/lib/scenarios";
import { safeErrorMessage } from "@/lib/security";

const RequestSchema = z.object({
  scenarioId: z.string().trim().min(1).max(100),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const sessions = await db
      .select()
      .from(roleplaySessions)
      .where(eq(roleplaySessions.userId, user.id))
      .orderBy(desc(roleplaySessions.createdAt))
      .limit(100);
    return NextResponse.json({ sessions });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load roleplay sessions") },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const { scenarioId } = RequestSchema.parse(await req.json());
    const found = CURATED_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) {
      return NextResponse.json({ error: "Scenario not found" }, { status: 404 });
    }

    const initialMessages: RoleplayMessage[] = [
      {
        role: "partner",
        text: found.openingLine,
        furigana: found.openingLineFurigana,
        createdAt: new Date().toISOString(),
      },
    ];

    const [session] = await db
      .insert(roleplaySessions)
      .values({
        userId: user.id,
        scenarioId: found.id,
        language: found.language,
        register: found.register,
        title: found.title,
        partnerRole: found.partnerRole,
        setting: found.setting,
        userGoal: found.userGoal,
        messages: initialMessages,
      })
      .returning();

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to start roleplay") },
      { status: 400 }
    );
  }
}
