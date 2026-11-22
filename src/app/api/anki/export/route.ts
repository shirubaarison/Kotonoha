import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, srsCards } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import {
  buildAnkiTsv,
  formatNoteForAnki,
  formatSrsCardForAnki,
  type AnkiCardPayload,
} from "@/lib/anki";
import { safeErrorMessage, sanitizeAnkiSource } from "@/lib/security";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const source = sanitizeAnkiSource(searchParams.get("source"));
    const deckName =
      searchParams.get("deck")?.trim().slice(0, 80) || "言の葉::Output";
    const user = await getCurrentUser();

    const payloads: AnkiCardPayload[] = [];

    if (source === "srs" || source === "all") {
      const cards = await db
        .select()
        .from(srsCards)
        .where(eq(srsCards.userId, user.id))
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
        .where(eq(notes.userId, user.id))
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
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Export failed") },
      { status: 500 }
    );
  }
}
