import { NextResponse } from "next/server";
import { desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { notes, srsCards } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  buildAnkiTsv,
  formatNoteForAnki,
  formatSrsCardForAnki,
  type AnkiCardPayload,
} from "@/lib/anki";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const source = searchParams.get("source") || "all";
    const deckName = searchParams.get("deck")?.trim() || "言の葉::Output";
    const user = await getCurrentUser();

    const payloads: AnkiCardPayload[] = [];

    if (source === "srs" || source === "all") {
      const cards = await db
        .select()
        .from(srsCards)
        .where(or(eq(srsCards.userId, user.id), isNull(srsCards.userId)))
        .orderBy(desc(srsCards.createdAt))
        .limit(500);
      for (const c of cards) {
        if (c.language === "ja") {
          payloads.push(formatSrsCardForAnki(c));
        }
      }
    }

    if (source === "notes" || source === "all") {
      const userNotes = await db
        .select()
        .from(notes)
        .where(or(eq(notes.userId, user.id), isNull(notes.userId)))
        .orderBy(desc(notes.createdAt))
        .limit(500);
      for (const n of userNotes) {
        payloads.push(formatNoteForAnki(n));
      }
    }

    const tsv = buildAnkiTsv(payloads, deckName);
    return new NextResponse(tsv, {
      status: 200,
      headers: {
        "Content-Type": "text/tab-separated-values; charset=utf-8",
        "Content-Disposition": `attachment; filename="kotonoha-anki-${source}.tsv"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
