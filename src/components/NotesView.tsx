"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { NoteRow } from "@/db/schema";
import { ShrineHeroBanner } from "./JapaneseMotifs";
import { SpeakButton } from "./SpeakButton";
import { AnkiSyncBar } from "./AnkiSyncBar";
import { useUser } from "./UserProvider";

export function NotesView() {
  const { t } = useUser();
  const [notesList, setNotesList] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Quick-add form
  const [newQuote, setNewQuote] = useState("");
  const [newBody, setNewBody] = useState("");
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const addFormRef = useRef<HTMLFormElement>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notes", { cache: "no-store" });
      const data = await res.json();
      setNotesList(data.notes ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
    const onCreated = () => {
      loadNotes();
    };
    window.addEventListener("kotonoha:note-created", onCreated);
    return () => window.removeEventListener("kotonoha:note-created", onCreated);
  }, [loadNotes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notesList;
    return notesList.filter(
      (n) =>
        n.quote.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
    );
  }, [notesList, search]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!newQuote.trim() || creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote: newQuote.trim(),
          body: newBody.trim(),
          sourcePath: "/notes",
        }),
      });
      if (res.ok) {
        setNewQuote("");
        setNewBody("");
        await loadNotes();
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit(id: string) {
    if (savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: editBody.trim() }),
      });
      if (res.ok) {
        setEditingId(null);
        await loadNotes();
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/notes/${id}`, { method: "DELETE" });
    await loadNotes();
  }

  function handleBodyKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      e.preventDefault();
      addFormRef.current?.requestSubmit();
    }
  }

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle={t.notes.heroTitle}
        enSubtitle={t.notes.heroSubtitle}
      />

      {/* Quick Add Note */}
      <form
        ref={addFormRef}
        onSubmit={handleCreate}
        className="washi-card space-y-3 rounded-2xl p-4 sm:p-5"
      >
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="note-quote-input"
              className="mb-1 block text-xs font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {t.notes.phraseLabel}
            </label>
            <textarea
              id="note-quote-input"
              value={newQuote}
              onChange={(e) => setNewQuote(e.target.value)}
              onKeyDown={handleBodyKeyDown}
              lang="ja"
              placeholder={t.notes.phrasePlaceholder}
              className="auto-grow-textarea-sm resize-none rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
              }}
            />
          </div>
          <div>
            <label
              htmlFor="note-body-input"
              className="mb-1 block text-xs font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {t.notes.noteLabel}
            </label>
            <textarea
              id="note-body-input"
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              onKeyDown={handleBodyKeyDown}
              placeholder={t.notes.notePlaceholder}
              className="auto-grow-textarea-sm resize-none rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
              }}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!newQuote.trim() || creating}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-text)",
            }}
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>{t.notes.addBtn}</span>
          </button>
        </div>
      </form>

      {/* Search Bar & Anki Export */}
      {notesList.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: "var(--text-muted)" }}
              />
              <label htmlFor="notes-search" className="sr-only">
                Search notes
              </label>
              <input
                id="notes-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.notes.searchPlaceholder}
                className="w-full rounded-xl border py-2 pl-9 pr-3 text-sm outline-none"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--surface)",
                }}
              />
            </div>
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              {filteredNotes.length}
              {t.notes.countSuffix}
            </span>
          </div>
          <AnkiSyncBar source="notes" />
        </div>
      )}

      {/* Notes List */}
      {loading ? (
        <div
          className="flex items-center justify-center py-12"
          style={{ color: "var(--text-muted)" }}
        >
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          メモを読み込み中...
        </div>
      ) : filteredNotes.length === 0 ? (
        <div
          className="washi-card rounded-2xl p-8 text-center text-sm"
          style={{ color: "var(--text-muted)" }}
        >
          {notesList.length === 0 ? t.notes.emptyList : t.notes.emptySearch}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotes.map((note) => {
            const isEditing = editingId === note.id;
            return (
              <article key={note.id} className="washi-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-jp-serif text-base font-bold leading-snug">
                        「{note.quote}」
                      </p>
                      <SpeakButton text={note.quote} />
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          value={editBody}
                          onChange={(e) => setEditBody(e.target.value)}
                          placeholder="メモを入力..."
                          className="auto-grow-textarea-sm rounded-lg border p-2 text-sm outline-none"
                          style={{
                            borderColor: "var(--border)",
                            backgroundColor: "var(--bg)",
                          }}
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(note.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold"
                            style={{
                              backgroundColor: "var(--brand)",
                              color: "var(--brand-text)",
                            }}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t.common.save}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-medium"
                            style={{
                              borderColor: "var(--border)",
                              color: "var(--text-muted)",
                            }}
                          >
                            <X className="h-3.5 w-3.5" />
                            {t.common.cancel}
                          </button>
                        </div>
                      </div>
                    ) : note.body ? (
                      <p
                        className="whitespace-pre-wrap text-sm leading-relaxed"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {note.body}
                      </p>
                    ) : null}

                    <div
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {new Date(note.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(note.id);
                        setEditBody(note.body);
                      }}
                      aria-label="Edit note"
                      className="rounded p-1.5 opacity-60 hover:opacity-100"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id)}
                      aria-label="Delete note"
                      className="rounded p-1.5 opacity-60 hover:opacity-100"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
