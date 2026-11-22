import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { srsCards } from "@/db/schema";
import { isUnauthorizedError, requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/security";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid card id" }, { status: 400 });
    }

    await db
      .delete(srsCards)
      .where(and(eq(srsCards.id, id), eq(srsCards.userId, user.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to delete card" }, { status: 500 });
  }
}
