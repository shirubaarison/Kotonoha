import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { roleplaySessions } from "@/db/schema";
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
      return NextResponse.json({ error: "Invalid session id" }, { status: 400 });
    }

    await db
      .delete(roleplaySessions)
      .where(and(eq(roleplaySessions.id, id), eq(roleplaySessions.userId, user.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to delete session" }, { status: 500 });
  }
}
