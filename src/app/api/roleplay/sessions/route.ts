import { NextResponse } from "next/server";
import { desc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleplaySessions, type RoleplayMessage } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { CURATED_SCENARIOS } from "@/lib/scenarios";

const RequestSchema = z.object({
  scenarioId: z.string().min(1),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const sessions = await db
      .select()
      .from(roleplaySessions)
      .where(
        or(
          eq(roleplaySessions.userId, user.id),
          isNull(roleplaySessions.userId)
        )
      )
      .orderBy(desc(roleplaySessions.createdAt))
      .limit(100);
    return NextResponse.json({ sessions });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load roleplay sessions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { scenarioId } = RequestSchema.parse(await req.json());
    const found = CURATED_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) {
      return NextResponse.json({ error: "Scenario not found" }, { status: 404 });
    }

    const user = await getCurrentUser();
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
    const message =
      err instanceof Error ? err.message : "Failed to start roleplay";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
