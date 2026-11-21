"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import type { UiLanguage } from "@/lib/i18n";

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "color-scheme";
const THEME_EVENT = "kotonoha:theme-change";

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Ignore storage access errors
  }
  return "system";
}

function applyColorSchemeMeta(pref: ThemePreference) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (meta) {
    meta.content = pref === "system" ? "light dark" : pref;
  }
}

export function ThemeSelector({ uiLanguage }: { uiLanguage: UiLanguage }) {
  const isJa = uiLanguage === "ja";
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [systemScheme, setSystemScheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const initial = readStoredPreference();
    setPreference(initial);
    applyColorSchemeMeta(initial);

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemScheme(mq.matches ? "dark" : "light");

    const onMediaChange = (e: MediaQueryListEvent) => {
      // Only update the system indicator label; never clear a user's pinned override
      setSystemScheme(e.matches ? "dark" : "light");
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const next =
        e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system";
      setPreference(next);
      applyColorSchemeMeta(next);
    };

    const onThemeEvent = () => {
      const next = readStoredPreference();
      setPreference(next);
      applyColorSchemeMeta(next);
    };

    mq.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    window.addEventListener(THEME_EVENT, onThemeEvent);
    return () => {
      mq.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(THEME_EVENT, onThemeEvent);
    };
  }, []);

  function selectPreference(next: ThemePreference) {
    setPreference(next);
    applyColorSchemeMeta(next);
    try {
      if (next === "system") {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Theme is still applied to the page even if persistence is blocked
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  const systemDetail = isJa
    ? systemScheme === "dark"
      ? "現在ダーク"
      : "現在ライト"
    : systemScheme === "dark"
      ? "Currently dark"
      : "Currently light";

  const options: Array<{
    id: ThemePreference;
    label: string;
    detail?: string;
    icon: typeof Sun;
  }> = [
    {
      id: "system",
      label: isJa ? "システム" : "System",
      detail: isJa ? `（${systemDetail}）` : ` (${systemDetail})`,
      icon: Monitor,
    },
    { id: "light", label: isJa ? "ライト" : "Light", icon: Sun },
    { id: "dark", label: isJa ? "ダーク" : "Dark", icon: Moon },
  ];

  return (
    <div
      className="flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-center sm:gap-4"
      style={{ borderColor: "var(--border)" }}
    >
      <div>
        <div className="text-sm font-semibold">
          {isJa ? "カラーテーマ" : "Appearance"}
        </div>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {isJa
            ? "和紙ライト・墨ダーク・端末設定への自動追従を切り替えられます。"
            : "Choose Washi light, Sumi dark, or follow your system preference."}
        </p>
      </div>

      <div
        className="grid w-full grid-cols-3 gap-1 rounded-xl border p-1 sm:inline-flex sm:w-auto sm:rounded-full sm:p-0.5"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
        role="group"
        aria-label={isJa ? "カラーテーマ" : "Color theme"}
      >
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = preference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => selectPreference(opt.id)}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:rounded-full sm:px-3 sm:py-1"
              style={{
                backgroundColor: active ? "var(--brand)" : "transparent",
                color: active ? "var(--brand-text)" : "var(--text-muted)",
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {opt.label}
                {opt.detail && (
                  <span className="hidden sm:inline">{opt.detail}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Compact two-state sidebar toggle: switches to the opposite of the currently
 * rendered scheme, and removes the stored override when returning to system.
 */
export function SidebarThemeToggle({
  compact = false,
  uiLanguage,
}: {
  compact?: boolean;
  uiLanguage: UiLanguage;
}) {
  const isJa = uiLanguage === "ja";

  function handleToggle() {
    const systemScheme: "light" | "dark" = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches
      ? "dark"
      : "light";
    const stored = readStoredPreference();
    const rendered: "light" | "dark" =
      stored === "system" ? systemScheme : stored;
    const target: "light" | "dark" = rendered === "dark" ? "light" : "dark";
    const next: ThemePreference = target === systemScheme ? "system" : target;

    applyColorSchemeMeta(next);
    try {
      if (next === "system") {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Theme is still applied even if localStorage is blocked
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={isJa ? "ライト / ダーク切替" : "Toggle light / dark theme"}
      className={`flex items-center justify-center rounded-xl border text-xs font-semibold transition-colors hover:border-[var(--brand)]/60 ${
        compact ? "w-full px-1.5 py-1.5" : "h-8 w-9 shrink-0"
      }`}
      style={{
        borderColor: "var(--border)",
        backgroundColor: "var(--bg)",
        color: "var(--text)",
      }}
    >
      {/* Shown when currently rendered in light mode -> offers switch to dark */}
      <span className="theme-option-to-dark inline-flex items-center justify-center">
        <Moon
          className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]"
          aria-hidden="true"
        />
        <span className="sr-only">
          {isJa ? "ダークテーマに切替" : "Switch to dark"}
        </span>
      </span>

      {/* Shown when currently rendered in dark mode -> offers switch to light */}
      <span className="theme-option-to-light inline-flex items-center justify-center">
        <Sun
          className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]"
          aria-hidden="true"
        />
        <span className="sr-only">
          {isJa ? "ライトテーマに切替" : "Switch to light"}
        </span>
      </span>
    </button>
  );
}
