import { NextResponse } from "next/server";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { writingEntries } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const language = searchParams.get("language");
    const user = await getCurrentUser();
    const ownerCond = or(
      eq(writingEntries.userId, user.id),
      isNull(writingEntries.userId)
    );

    const rows =
      language === "en" || language === "ja"
        ? await db
            .select()
            .from(writingEntries)
            .where(and(ownerCond, eq(writingEntries.language, language)))
            .orderBy(desc(writingEntries.createdAt))
            .limit(50)
        : await db
            .select()
            .from(writingEntries)
            .where(ownerCond)
            .orderBy(desc(writingEntries.createdAt))
            .limit(50);

    const tagCounts = new Map<string, number>();
    for (const row of rows) {
      for (const tag of row.errorTags ?? []) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    const topTags = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    return NextResponse.json({ entries: rows, topTags });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load entries";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
