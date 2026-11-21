"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Square, Volume2 } from "lucide-react";
import { stripFuriganaMarkup } from "@/lib/furigana";
import { useUser } from "./UserProvider";

interface SpeakButtonProps {
  text: string;
  voice?: string;
  label?: string;
  className?: string;
  autoPlay?: boolean;
}

export function SpeakButton({
  text,
  voice,
  label,
  className = "",
  autoPlay = false,
}: SpeakButtonProps) {
  const { user, uiLanguage } = useUser();
  const [status, setStatus] = useState<"idle" | "loading" | "playing">("idle");
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const errorTimerRef = useRef<number | null>(null);

  function stopAudio() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setStatus("idle");
  }

  useEffect(() => {
    return () => {
      stopAudio();
      if (errorTimerRef.current) {
        window.clearTimeout(errorTimerRef.current);
      }
    };
  }, []);

  if (!user) {
    return null;
  }

  function showTransientError(msg: string) {
    setError(msg);
    if (errorTimerRef.current) {
      window.clearTimeout(errorTimerRef.current);
    }
    errorTimerRef.current = window.setTimeout(() => {
      setError(null);
    }, 4000);
  }

  async function playAudio() {
    if (!text.trim()) return;

    stopAudio();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading");
    setError(null);

    try {
      const cleanText = stripFuriganaMarkup(text).trim();
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ text: cleanText, voice }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Audio synthesis unavailable");
      }

      const blob = await res.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      urlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopAudio();
      audio.onerror = () => {
        showTransientError("Audio playback failed");
        stopAudio();
      };

      setStatus("playing");
      await audio.play();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        return;
      }
      showTransientError(e instanceof Error ? e.message : "Audio playback failed");
      setStatus("idle");
    }
  }

  useEffect(() => {
    if (!autoPlay || !user || !text.trim()) return;
    void playAudio();
    return () => {
      stopAudio();
    };
    // Trigger once per revealed card/text when autoPlay is enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, text, voice, user?.id]);

  async function handleClick() {
    if (status === "playing") {
      stopAudio();
      return;
    }
    if (!text.trim() || status === "loading") return;
    await playAudio();
  }

  const isIconOnly = !label && !error;
  const errorLabel = uiLanguage === "ja" ? "再生エラー" : "Playback failed";

  return (
    <button
      type="button"
      onClick={handleClick}
      title={error || (status === "playing" ? "Stop audio" : "Listen")}
      aria-label={label || (status === "playing" ? "Stop audio" : "Listen")}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-all hover:border-[var(--brand)]/50 hover:text-[var(--brand)] ${
        isIconOnly ? "h-8 w-8 p-0" : "px-2.5 py-1"
      } ${
        status === "playing"
          ? "ring-2 ring-[var(--brand)]/40"
          : ""
      } ${className}`}
      style={{
        borderColor: error
          ? "color-mix(in srgb, var(--del-text) 35%, transparent)"
          : status === "playing" || status === "loading"
            ? "var(--brand)"
            : "var(--border)",
        backgroundColor: error
          ? "var(--del-bg)"
          : status === "playing"
            ? "var(--brand)"
            : status === "loading"
              ? "var(--brand-soft)"
              : "var(--surface)",
        color: error
          ? "var(--del-text)"
          : status === "playing"
            ? "var(--brand-text)"
            : status === "loading"
              ? "var(--brand)"
              : "var(--text-muted)",
      }}
    >
      {status === "loading" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : status === "playing" ? (
        <Square className="h-3 w-3 animate-pulse fill-current" aria-hidden="true" />
      ) : error ? (
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {error ? (
        <span className="text-[11px] font-semibold">{errorLabel}</span>
      ) : label ? (
        <span>{label}</span>
      ) : null}
    </button>
  );
}
