"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { useUser } from "./UserProvider";

interface VoiceRecorderButtonProps {
  onTranscript: (text: string, durationSec: number) => void;
  mode?: "verbatim" | "smart";
  maxSeconds?: number;
  disabled?: boolean;
  label?: string;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

export function VoiceRecorderButton({
  onTranscript,
  mode = "smart",
  maxSeconds = 90,
  disabled = false,
  label,
}: VoiceRecorderButtonProps) {
  const { uiLanguage } = useUser();
  const isJa = uiLanguage === "ja";

  const [state, setState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function cleanupStream() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }

  useEffect(() => {
    return () => {
      cleanupStream();
    };
  }, []);

  function stopRecording() {
    const rec = recorderRef.current;
    if (rec && rec.state === "recording") {
      rec.stop();
    }
  }

  async function startRecording() {
    if (disabled || state !== "idle") return;
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(
        isJa
          ? "このブラウザは音声録音に対応していません。"
          : "Audio recording is not supported in this browser."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - startedAtRef.current) / 1000)
        );
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        cleanupStream();

        if (blob.size === 0) {
          setState("idle");
          return;
        }

        setState("transcribing");
        try {
          const ext = finalMime.includes("mp4")
            ? "m4a"
            : finalMime.includes("ogg")
              ? "ogg"
              : "webm";
          const fd = new FormData();
          fd.append("audio", new File([blob], `recording.${ext}`, { type: finalMime }));
          fd.append("mode", mode);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: fd,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Transcription failed");
          if (data.text?.trim()) {
            onTranscript(data.text.trim(), durationSec);
          } else {
            setError(
              isJa
                ? "音声を認識できませんでした。もう一度話してみてください。"
                : "Could not hear speech. Please try again."
            );
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : isJa
                ? "文字起こしに失敗しました。"
                : "Transcription failed."
          );
        } finally {
          setState("idle");
          setElapsedSec(0);
        }
      };

      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setState("recording");
      recorder.start();

      timerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSec(sec);
        if (sec >= maxSeconds) {
          stopRecording();
        }
      }, 250);
    } catch {
      cleanupStream();
      setState("idle");
      setError(
        isJa
          ? "マイクへのアクセスが許可されていません。"
          : "Microphone permission was denied."
      );
    }
  }

  const mm = Math.floor(elapsedSec / 60);
  const ss = String(elapsedSec % 60).padStart(2, "0");

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={disabled || state === "transcribing"}
        onClick={state === "recording" ? stopRecording : startRecording}
        aria-label={
          state === "recording"
            ? isJa
              ? "録音を停止"
              : "Stop recording"
            : label || (isJa ? "声で話す" : "Speak")
        }
        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
        style={
          state === "recording"
            ? {
                borderColor: "var(--brand)",
                backgroundColor: "var(--brand)",
                color: "var(--brand-text)",
              }
            : {
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
              }
        }
      >
        {state === "transcribing" ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>{isJa ? "文字起こし中..." : "Transcribing..."}</span>
          </>
        ) : state === "recording" ? (
          <>
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>
              {isJa ? "停止" : "Stop"} {mm}:{ss}
            </span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label || (isJa ? "声で話す" : "Speak")}</span>
          </>
        )}
      </button>

      {error && (
        <span className="text-[11px]" style={{ color: "var(--del-text)" }}>
          {error}
        </span>
      )}
    </span>
  );
}
