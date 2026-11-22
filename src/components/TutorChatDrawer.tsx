"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { usePathname } from "next/navigation";
import {
  GraduationCap,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { TutorReplyResult } from "@/lib/schemas";
import { parseSseEvents } from "@/lib/tutor-stream";
import { RubyText } from "./RubyText";
import { SpeakButton } from "./SpeakButton";
import { useUser } from "./UserProvider";

export interface AskTutorEventDetail {
  quote: string;
  sourcePath?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  quote?: string;
  examples?: TutorReplyResult["examples"];
  followUps?: string[];
  streaming?: boolean;
}

const STARTERS = {
  ja: [
    "「〜ておく」と「〜てある」の違いは？",
    "やわらかい断り方のフレーズを教えて",
    "「すみません」と「申し訳ありません」の使い分け",
  ],
  en: [
    "Difference between 〜ておく and 〜てある?",
    "How do I politely decline an invite in Japanese?",
    "When to use ため口 vs 丁寧語 vs 敬語?",
  ],
} as const;

export function TutorChatDrawer() {
  const pathname = usePathname();
  const { user, uiLanguage, showFurigana, refreshProfile } = useUser();
  const isJa = uiLanguage === "ja";

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Sync React `open` state with native non-modal `<dialog>.show()` / `.close()`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.show();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, sending, open]);

  const sendMessage = useCallback(
    async (text: string, quote?: string, sourcePathOverride?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "user",
        text: trimmed,
        quote,
      };
      const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      setInput("");
      setError(null);
      setSending(true);

      let assistantInserted = false;

      const upsertAssistant = (
        updater: (existing: ChatMessage | undefined) => ChatMessage
      ) => {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === assistantId);
          if (idx === -1) {
            return [...prev, updater(undefined)];
          }
          const copy = [...prev];
          copy[idx] = updater(copy[idx]);
          return copy;
        });
      };

      try {
        const res = await fetch("/api/tutor", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          signal: controller.signal,
          body: JSON.stringify({
            messages: nextHistory.map((m) => ({
              role: m.role,
              text: m.text,
              quote: m.quote,
            })),
            sourcePath: sourcePathOverride ?? pathname,
            uiLanguage,
          }),
        });

        const contentType = res.headers.get("content-type") ?? "";

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(
            data.error ||
              (isJa
                ? "先生からの返答を取得できませんでした。"
                : "Could not get a response from the tutor.")
          );
        }

        if (contentType.includes("text/event-stream") && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = "";
          let receivedDone = false;

          const handleEvents = (events: ReturnType<typeof parseSseEvents>["events"]) => {
            for (const ev of events) {
              if (ev.type === "delta") {
                assistantInserted = true;
                upsertAssistant((existing) => ({
                  id: assistantId,
                  role: "assistant",
                  text: (existing?.text ?? "") + ev.text,
                  streaming: true,
                }));
              } else if (ev.type === "done") {
                receivedDone = true;
                assistantInserted = true;
                const reply = ev.reply;
                upsertAssistant(() => ({
                  id: assistantId,
                  role: "assistant",
                  text: reply.explanation,
                  examples: reply.examples,
                  followUps: reply.followUps,
                  streaming: false,
                }));
              } else if (ev.type === "error") {
                throw new Error(ev.error);
              }
            }
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            sseBuffer += decoder.decode(value, { stream: true });
            const parsed = parseSseEvents(sseBuffer);
            sseBuffer = parsed.remainder;
            handleEvents(parsed.events);
          }

          sseBuffer += decoder.decode();
          if (sseBuffer.trim()) {
            const parsed = parseSseEvents(`${sseBuffer}\n\n`);
            handleEvents(parsed.events);
          }

          if (assistantInserted && !receivedDone) {
            upsertAssistant((existing) => ({
              ...(existing ?? { id: assistantId, role: "assistant", text: "" }),
              streaming: false,
            }));
          }
          void refreshProfile();
        } else {
          const data = await res.json().catch(() => ({}));
          if (!data.reply) {
            throw new Error(
              data.error ||
                (isJa
                  ? "先生からの返答を取得できませんでした。"
                  : "Could not get a response from the tutor.")
            );
          }
          const reply = data.reply as TutorReplyResult;
          upsertAssistant(() => ({
            id: assistantId,
            role: "assistant",
            text: reply.explanation,
            examples: reply.examples,
            followUps: reply.followUps,
            streaming: false,
          }));
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (assistantInserted) {
          upsertAssistant((existing) => ({
            ...(existing ?? { id: assistantId, role: "assistant", text: "" }),
            streaming: false,
          }));
        }
        setError(
          err instanceof Error
            ? err.message
            : isJa
              ? "エラーが発生しました。"
              : "Something went wrong."
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setSending(false);
        }
      }
    },
    [isJa, pathname, refreshProfile, uiLanguage]
  );

  // Listen for "Ask Tutor" events dispatched from HighlightNotePopover
  useEffect(() => {
    if (!user) return;

    function handleAskTutor(e: Event) {
      const custom = e as CustomEvent<AskTutorEventDetail>;
      const quote = custom.detail?.quote?.trim();
      if (!quote) return;

      setOpen(true);
      const promptText = isJa
        ? `「${quote}」の意味やニュアンス、自然な使い方をわかりやすく教えてください。`
        : `Please explain the meaning, nuance, and natural usage of 「${quote}」.`;
      void sendMessage(promptText, quote, custom.detail?.sourcePath);
    }

    window.addEventListener("kotonoha:ask-tutor", handleAskTutor);
    return () => {
      window.removeEventListener("kotonoha:ask-tutor", handleAskTutor);
    };
  }, [isJa, sendMessage, user]);

  // Close drawer with Escape when focus is inside the drawer
  function handleDialogKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending || !input.trim()) return;
    void sendMessage(input);
  }

  function handleInputKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  if (!user || pathname === "/login" || pathname === "/welcome") {
    return null;
  }

  return (
    <>
      {/* Floating Tutor Launcher Button */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setTimeout(() => inputRef.current?.focus(), 60);
          }}
          aria-label={isJa ? "言の葉先生に質問する" : "Open Japanese Tutor chat"}
          className="fixed right-4 bottom-4 z-30 inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold shadow-lg transition-transform hover:-translate-y-0.5 sm:right-6 sm:bottom-6 sm:text-sm"
          style={{
            backgroundColor: "var(--brand)",
            borderColor: "color-mix(in srgb, var(--brand) 70%, black)",
            color: "var(--brand-text)",
          }}
        >
          <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{isJa ? "先生に聞く" : "Ask Tutor"}</span>
        </button>
      )}

      {/* Non-modal Native <dialog> Tutor Chat Drawer (page stays interactive for highlighting) */}
      <dialog
        ref={dialogRef}
        aria-labelledby="tutor-drawer-title"
        onClose={() => setOpen(false)}
        onKeyDown={handleDialogKeyDown}
        className="tutor-drawer animate-pop-in fixed right-3 bottom-3 left-auto z-40 m-0 h-[min(37rem,calc(100dvh-1.5rem))] w-[min(24rem,calc(100dvw-1.5rem))] flex-col overflow-hidden rounded-2xl border p-0 shadow-2xl sm:right-6 sm:bottom-6"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--bg)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand)",
              }}
            >
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="tutor-drawer-title"
                className="font-jp-serif truncate text-sm font-bold"
              >
                {isJa ? "言の葉 先生" : "Kotonoha Tutor"}
              </h2>
              <p
                className="truncate text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                {isJa
                  ? "文法・ニュアンス・自然な言い回しを解説"
                  : "Grammar, nuance & natural Japanese Q&A"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  abortRef.current = null;
                  setSending(false);
                  setMessages([]);
                  setError(null);
                }}
                title={isJa ? "会話をリセット" : "Clear chat"}
                aria-label={isJa ? "会話をリセット" : "Clear chat"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              title={isJa ? "閉じる" : "Close tutor chat"}
              aria-label={isJa ? "閉じる" : "Close tutor chat"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div
          ref={listRef}
          className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5"
        >
          {messages.length === 0 ? (
            <div className="space-y-4 py-3">
              <div
                className="rounded-xl border p-3.5 text-xs leading-relaxed"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                  color: "var(--text-muted)",
                }}
              >
                <p className="font-semibold text-[var(--text)]">
                  {isJa
                    ? "気になる表現をハイライトして送れます"
                    : "Highlight any Japanese text on the page to ask about it"}
                </p>
                <p className="mt-1">
                  {isJa
                    ? "記事やロールプレイの文章をドラッグ選択して「先生に聞く」を押すと、ニュアンスや例文をすぐに解説します。"
                    : "Select any word or sentence anywhere in Kotonoha and tap Ask Tutor, or type a question below."}
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  className="flex items-center gap-1 text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Sparkles className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                  <span>{isJa ? "よくある質問" : "Try asking"}</span>
                </div>
                {STARTERS[uiLanguage].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(q)}
                    className="block w-full rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors hover:border-[var(--brand)]/50"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--surface)",
                      color: "var(--text)",
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end">
                  <div
                    className="max-w-[85%] space-y-1.5 rounded-2xl rounded-br-sm px-3.5 py-2.5 text-xs leading-relaxed"
                    style={{
                      backgroundColor: "var(--brand)",
                      color: "var(--brand-text)",
                    }}
                  >
                    {msg.quote && (
                      <div className="rounded-lg bg-black/15 px-2.5 py-1 font-jp-serif text-[11px] font-semibold">
                        「{msg.quote}」
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="space-y-2">
                  <div
                    className="max-w-[92%] space-y-2.5 rounded-2xl rounded-bl-sm border px-3.5 py-2.5 text-xs leading-relaxed"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                      color: "var(--text)",
                    }}
                  >
                    <p className="whitespace-pre-wrap">
                      {msg.text}
                      {msg.streaming && (
                        <span
                          aria-hidden="true"
                          className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle rounded-xs bg-[var(--brand)]"
                        />
                      )}
                    </p>

                    {msg.examples && msg.examples.length > 0 && (
                      <div className="space-y-1.5 border-t border-[var(--border)] pt-2">
                        {msg.examples.map((ex, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border px-2.5 py-2"
                            style={{
                              borderColor: "var(--border)",
                              backgroundColor: "var(--surface)",
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-jp-serif text-xs font-semibold leading-[1.9]">
                                <RubyText
                                  text={ex.jp}
                                  furigana={ex.furigana}
                                  showFurigana={showFurigana}
                                />
                              </p>
                              <SpeakButton text={ex.jp} />
                            </div>
                            {ex.note && (
                              <p
                                className="mt-0.5 text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {ex.note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.followUps && msg.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.followUps.map((q) => (
                          <button
                            key={q}
                            type="button"
                            disabled={sending}
                            onClick={() => void sendMessage(q)}
                            className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50"
                            style={{
                              borderColor: "var(--border)",
                              backgroundColor: "var(--surface)",
                              color: "var(--text-muted)",
                            }}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )
          )}

          {sending && !messages.some((m) => m.streaming) && (
            <div
              className="inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
                color: "var(--text-muted)",
              }}
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand)]" />
              <span>{isJa ? "先生が考えています..." : "Tutor is thinking..."}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor: "color-mix(in srgb, var(--del-text) 35%, transparent)",
                backgroundColor: "var(--del-bg)",
                color: "var(--del-text)",
              }}
            >
              {error}
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex shrink-0 items-end gap-2 border-t px-3 py-2.5"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--bg)",
          }}
        >
          <label htmlFor="tutor-chat-input" className="sr-only">
            {isJa ? "先生への質問を入力" : "Ask the Japanese tutor"}
          </label>
          <textarea
            id="tutor-chat-input"
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={
              isJa
                ? "文法やニュアンスを質問...（Enterで送信）"
                : "Ask about grammar, nuance, or phrasing..."
            }
            className="auto-grow-textarea-sm flex-1 resize-none rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand)]"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--text)",
            }}
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label={isJa ? "送信" : "Send"}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-opacity hover:opacity-90 disabled:opacity-45"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-text)",
            }}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </dialog>
    </>
  );
}
