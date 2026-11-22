import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { writingEntries } from "@/db/schema";
import { isUnauthorizedError, requireUser } from "@/lib/auth";
import { awardXp } from "@/lib/progress";
import { isUuid, safeErrorMessage } from "@/lib/security";

const PatchSchema = z.object({
  recallAttempt: z.string().trim().min(1).max(4000),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid entry id" }, { status: 400 });
    }

    const [entry] = await db
      .select()
      .from(writingEntries)
      .where(and(eq(writingEntries.id, id), eq(writingEntries.userId, user.id)))
      .limit(1);

    if (!entry) {
      return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    }
    return NextResponse.json({ entry });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load entry" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid entry id" }, { status: 400 });
    }

    const body = PatchSchema.parse(await req.json());
    const [existing] = await db
      .select({ recallAttempt: writingEntries.recallAttempt })
      .from(writingEntries)
      .where(and(eq(writingEntries.id, id), eq(writingEntries.userId, user.id)))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    }

    const [updated] = await db
      .update(writingEntries)
      .set({ recallAttempt: body.recallAttempt })
      .where(and(eq(writingEntries.id, id), eq(writingEntries.userId, user.id)))
      .returning();

    let xpGained = 0;
    if (!existing.recallAttempt) {
      const chars = body.recallAttempt.replace(/\s/g, "").length;
      xpGained = 15;
      await awardXp({
        userId: user.id,
        kind: "recall",
        amount: xpGained,
        label: "記憶からの書き直し",
        charsAdded: chars,
      });
    }

    return NextResponse.json({ entry: updated, xpGained });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Update failed") },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid entry id" }, { status: 400 });
    }

    await db
      .delete(writingEntries)
      .where(and(eq(writingEntries.id, id), eq(writingEntries.userId, user.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
