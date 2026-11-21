"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { UserRow, XpEventRow } from "@/db/schema";
import type { DailyActivity } from "@/lib/heatmap";
import { UI_STRINGS, type UiLanguage, type UiStrings } from "@/lib/i18n";

const GUEST_FURIGANA_KEY = "kotonoha_guest_furigana";
const GUEST_LANG_KEY = "kotonoha_guest_ui_language";

export interface LevelInfo {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  pct: number;
}

export interface UsageSummary {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  creditLimitUsd: number;
  remainingCreditUsd: number;
  creditUsedPct: number;
  creditLimitReached: boolean;
  byModel: Array<{
    model: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
  }>;
}

interface UserContextValue {
  user: UserRow | null;
  levelInfo: LevelInfo;
  googleOAuthEnabled: boolean;
  recentEvents: XpEventRow[];
  activityHeatmap: DailyActivity[];
  usageSummary: UsageSummary;
  loading: boolean;
  uiLanguage: UiLanguage;
  t: UiStrings;
  showFurigana: boolean;
  refreshProfile: () => Promise<void>;
  updatePreferences: (patch: {
    uiLanguage?: UiLanguage;
    showFurigana?: boolean;
    defaultRegister?: "tameguchi" | "teineigo" | "keigo";
    ttsVoice?: string;
    partnerVoice?: string;
    pregenerateAudio?: boolean;
    avatarUrl?: string;
  }) => Promise<void>;
}

const DEFAULT_LEVEL: LevelInfo = {
  level: 1,
  currentLevelXp: 0,
  nextLevelXp: 100,
  pct: 0,
};

const DEFAULT_USAGE: UsageSummary = {
  totalRequests: 0,
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalTokens: 0,
  totalCostUsd: 0,
  creditLimitUsd: 2,
  remainingCreditUsd: 2,
  creditUsedPct: 0,
  creditLimitReached: false,
  byModel: [],
};

const UserContext = createContext<UserContextValue>({
  user: null,
  levelInfo: DEFAULT_LEVEL,
  googleOAuthEnabled: false,
  recentEvents: [],
  activityHeatmap: [],
  usageSummary: DEFAULT_USAGE,
  loading: true,
  uiLanguage: "ja",
  t: UI_STRINGS.ja,
  showFurigana: true,
  refreshProfile: async () => {},
  updatePreferences: async () => {},
});

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserRow | null>(null);
  const [levelInfo, setLevelInfo] = useState<LevelInfo>(DEFAULT_LEVEL);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [recentEvents, setRecentEvents] = useState<XpEventRow[]>([]);
  const [activityHeatmap, setActivityHeatmap] = useState<DailyActivity[]>([]);
  const [usageSummary, setUsageSummary] = useState<UsageSummary>(DEFAULT_USAGE);
  const [loading, setLoading] = useState(true);
  const [guestShowFurigana, setGuestShowFurigana] = useState(true);
  const [guestUiLanguage, setGuestUiLanguage] = useState<UiLanguage>("ja");
  const isSignedInRef = useRef(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(GUEST_FURIGANA_KEY);
      if (saved === "false") setGuestShowFurigana(false);
      const savedLang = window.localStorage.getItem(GUEST_LANG_KEY);
      if (savedLang === "en" || savedLang === "ja") {
        setGuestUiLanguage(savedLang);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      if (!res.ok) {
        if (res.status === 401) {
          isSignedInRef.current = false;
          setUser(null);
          setLevelInfo(DEFAULT_LEVEL);
          setRecentEvents([]);
          setActivityHeatmap([]);
          setUsageSummary(DEFAULT_USAGE);
        }
        return;
      }
      const data = await res.json();
      isSignedInRef.current = Boolean(data.user);
      setUser(data.user ?? null);
      setLevelInfo(data.levelInfo ?? DEFAULT_LEVEL);
      setGoogleOAuthEnabled(Boolean(data.googleOAuthEnabled));
      setRecentEvents(data.recentEvents ?? []);
      setActivityHeatmap(data.activityHeatmap ?? []);
      if (data.usageSummary) setUsageSummary(data.usageSummary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const updatePreferences = useCallback(
    async (patch: {
      uiLanguage?: UiLanguage;
      showFurigana?: boolean;
      defaultRegister?: "tameguchi" | "teineigo" | "keigo";
      ttsVoice?: string;
      partnerVoice?: string;
      avatarUrl?: string;
    }) => {
      if (typeof patch.showFurigana === "boolean") {
        setGuestShowFurigana(patch.showFurigana);
        try {
          window.localStorage.setItem(
            GUEST_FURIGANA_KEY,
            String(patch.showFurigana)
          );
        } catch {
          // Ignore storage errors
        }
      }

      if (patch.uiLanguage === "en" || patch.uiLanguage === "ja") {
        setGuestUiLanguage(patch.uiLanguage);
        try {
          window.localStorage.setItem(GUEST_LANG_KEY, patch.uiLanguage);
        } catch {
          // Ignore storage errors
        }
      }

      if (!isSignedInRef.current) return;

      setUser((prev) => (prev ? { ...prev, ...patch } : prev));
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        if (data.levelInfo) setLevelInfo(data.levelInfo);
      }
    },
    []
  );

  const uiLanguage: UiLanguage = user
    ? user.uiLanguage === "en"
      ? "en"
      : "ja"
    : guestUiLanguage;

  return (
    <UserContext.Provider
      value={{
        user,
        levelInfo,
        googleOAuthEnabled,
        recentEvents,
        activityHeatmap,
        usageSummary,
        loading,
        uiLanguage,
        t: UI_STRINGS[uiLanguage],
        showFurigana: user ? user.showFurigana : guestShowFurigana,
        refreshProfile,
        updatePreferences,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}
