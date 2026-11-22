import { NextResponse, after } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { stripFuriganaMarkup } from "@/lib/furigana";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsAudio } from "@/lib/tts";

const CreateNoteSchema = z.object({
  quote: z.string().trim().min(1, "Highlight or enter a phrase first.").max(1000),
  body: z.string().trim().max(2000).optional().default(""),
  sourcePath: z.string().trim().max(200).optional().nullable(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const rows = await db
      .select()
      .from(notes)
      .where(eq(notes.userId, user.id))
      .orderBy(desc(notes.createdAt))
      .limit(200);

    return NextResponse.json({ notes: rows });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load notes") },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = CreateNoteSchema.parse(await req.json());
    const user = await getCurrentUser();

    const [note] = await db
      .insert(notes)
      .values({
        userId: user.id,
        quote: stripFuriganaMarkup(body.quote),
        body: body.body,
        sourcePath: body.sourcePath ?? null,
      })
      .returning();

    after(() =>
      prewarmTtsAudio({
        text: note.quote,
        voice: user.ttsVoice,
        enabled: user.pregenerateAudio,
      })
    );

    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to save note") },
      { status: 400 }
    );
  }
}
