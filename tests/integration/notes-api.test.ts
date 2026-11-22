import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, users, type UserRow } from "@/db/schema";

let testUser: UserRow;

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: vi.fn() };
});

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  const getFresh = async () => {
    const [fresh] = await db
      .select()
      .from(users)
      .where(eq(users.id, testUser.id))
      .limit(1);
    return fresh;
  };
  return {
    ...actual,
    getCurrentUser: getFresh,
    requireUser: getFresh,
  };
});

import { GET as listNotes, POST as createNote } from "@/app/api/notes/route";
import { PATCH as patchNote, DELETE as deleteNote } from "@/app/api/notes/[id]/route";

describe("Notes API integration (PostgreSQL)", () => {
  beforeAll(async () => {
    const [created] = await db
      .insert(users)
      .values({
        name: "Notes Test User",
        email: `test-notes-${Date.now()}@example.com`,
      })
      .returning();
    testUser = created;
  });

  afterAll(async () => {
    if (testUser?.id) {
      await db.delete(users).where(eq(users.id, testUser.id));
    }
  });

  it("creates, lists, edits, and deletes a highlighted note", async () => {
    const createRes = await createNote(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote: "{角|かど}を{立|た}てずに",
          body: "Without causing friction / politely",
          sourcePath: "/",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { note } = await createRes.json();
    // Furigana markup stripped on save
    expect(note.quote).toBe("角を立てずに");

    const listRes = await listNotes();
    const listData = await listRes.json();
    expect(listData.notes.some((n: { id: string }) => n.id === note.id)).toBe(true);

    const patchRes = await patchNote(
      new Request(`http://localhost/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: "Softly, without offending anyone" }),
      }),
      { params: Promise.resolve({ id: note.id }) }
    );
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json();
    expect(patched.note.body).toBe("Softly, without offending anyone");

    const delRes = await deleteNote(
      new Request(`http://localhost/api/notes/${note.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: note.id }) }
    );
    expect(delRes.status).toBe(200);

    const remaining = await db.select().from(notes).where(eq(notes.id, note.id));
    expect(remaining).toHaveLength(0);
  });
});
