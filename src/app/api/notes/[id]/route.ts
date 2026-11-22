import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { isUnauthorizedError, requireUser } from "@/lib/auth";
import { stripFuriganaMarkup } from "@/lib/furigana";
import { isUuid } from "@/lib/security";

const PatchNoteSchema = z.object({
  quote: z.string().trim().min(1).max(1000).optional(),
  body: z.string().trim().max(2000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid note id" }, { status: 400 });
    }

    const body = PatchNoteSchema.parse(await req.json());

    const [updated] = await db
      .update(notes)
      .set({
        ...(body.quote !== undefined ? { quote: stripFuriganaMarkup(body.quote) } : {}),
        ...(body.body !== undefined ? { body: body.body } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }
    return NextResponse.json({ note: updated });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const message = err instanceof Error ? err.message : "Failed to update note";
    return NextResponse.json({ error: message }, { status: 400 });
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
      return NextResponse.json({ error: "Invalid note id" }, { status: 400 });
    }

    await db
      .delete(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to delete note" }, { status: 500 });
  }
}
