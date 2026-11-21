"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  Home,
  MessagesSquare,
  AudioLines,
  MessageCircle,
  PenLine,
  BookOpen,
  Repeat,
  StickyNote,
  History,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Coins,
} from "lucide-react";
import { formatUsd } from "@/lib/pricing";
import { ToriiSunLogo } from "./JapaneseMotifs";
import { JapaneseAvatar } from "./JapaneseAvatar";
import { SidebarThemeToggle } from "./ThemeSelector";
import { useUser } from "./UserProvider";

const STORAGE_KEY = "kotonoha_sidebar_collapsed";

export function AppShell({
  children,
  initialSignedIn = false,
}: {
  children: React.ReactNode;
  initialSignedIn?: boolean;
}) {
  const pathname = usePathname();
  const { user, loading, levelInfo, usageSummary, uiLanguage, t, updatePreferences } = useUser();
  const [dueCount, setDueCount] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const creditHovercardId = useId();
  const creditHovercardRef = useRef<HTMLDivElement>(null);
  const hoverShowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function supportsNativeInterestFor(): boolean {
    return (
      typeof HTMLButtonElement !== "undefined" &&
      "interestForElement" in HTMLButtonElement.prototype
    );
  }

  function clearHoverTimers() {
    if (hoverShowTimerRef.current) {
      clearTimeout(hoverShowTimerRef.current);
      hoverShowTimerRef.current = null;
    }
    if (hoverHideTimerRef.current) {
      clearTimeout(hoverHideTimerRef.current);
      hoverHideTimerRef.current = null;
    }
  }

  function showCreditHovercardFallback(delayMs: number) {
    if (supportsNativeInterestFor()) return;
    clearHoverTimers();
    const open = () => {
      const el = creditHovercardRef.current;
      if (!el || el.matches(":popover-open")) return;
      try {
        el.showPopover();
      } catch {
        // Ignore if popover API is unavailable
      }
    };
    if (delayMs <= 0) {
      open();
    } else {
      hoverShowTimerRef.current = setTimeout(open, delayMs);
    }
  }

  function hideCreditHovercardFallback(delayMs: number) {
    if (supportsNativeInterestFor()) return;
    clearHoverTimers();
    const close = () => {
      const el = creditHovercardRef.current;
      if (!el || !el.matches(":popover-open")) return;
      try {
        el.hidePopover();
      } catch {
        // Ignore if popover API is unavailable
      }
    };
    if (delayMs <= 0) {
      close();
    } else {
      hoverHideTimerRef.current = setTimeout(close, delayMs);
    }
  }

  useEffect(() => {
    return () => clearHoverTimers();
  }, []);

  // Dismiss fallback hovercard cleanly on Escape (WCAG 1.4.13)
  useEffect(() => {
    if (!collapsed) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        hideCreditHovercardFallback(0);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [collapsed]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "true") setCollapsed(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Close mobile drawer automatically on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    if (!user) {
      setDueCount(null);
      return;
    }
    let active = true;
    fetch("/api/srs/cards")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.dueCount === "number") {
          setDueCount(data.dueCount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname, user]);

  const navItems = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/roleplay", label: t.nav.roleplay, icon: MessagesSquare },
    { href: "/live", label: t.nav.live, icon: AudioLines },
    { href: "/chat", label: t.nav.chat, icon: MessageCircle },
    { href: "/practice", label: t.nav.practice, icon: PenLine },
    { href: "/blog", label: t.nav.blog, icon: BookOpen },
    { href: "/review", label: t.nav.srs, icon: Repeat, badge: dueCount },
    { href: "/notes", label: t.nav.notes, icon: StickyNote },
    { href: "/history", label: t.nav.history, icon: History },
  ];

  function isActive(href: string): boolean {
    return href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);
  }

  const toggleLabel = collapsed
    ? uiLanguage === "ja"
      ? "サイドバーを開く"
      : "Expand sidebar"
    : uiLanguage === "ja"
      ? "サイドバーを閉じる"
      : "Collapse sidebar";

  const openMobileLabel =
    uiLanguage === "ja" ? "メニューを開く" : "Open sidebar";
  const closeMobileLabel =
    uiLanguage === "ja" ? "メニューを閉じる" : "Close sidebar";

  function renderNavList(isCompact: boolean, onNavigate?: () => void) {
    return (
      <nav
        aria-label={onNavigate ? "Mobile sidebar navigation" : "Main navigation"}
        className="flex-1 space-y-1 overflow-y-auto px-2 py-3"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={isCompact ? item.label : undefined}
              className={`relative flex items-center rounded-xl text-sm font-medium transition-colors ${
                isCompact ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
              }`}
              style={{
                backgroundColor: active ? "var(--brand-soft)" : "transparent",
                color: active ? "var(--brand)" : "var(--text-muted)",
              }}
            >
              {active && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full"
                  style={{ backgroundColor: "var(--brand)" }}
                  aria-hidden="true"
                />
              )}
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!isCompact && (
                <span className="flex-1 truncate">{item.label}</span>
              )}
              {typeof item.badge === "number" && item.badge > 0 && (
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
                    isCompact ? "absolute right-1.5 top-1.5" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--brand)",
                    color: "var(--brand-text)",
                  }}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    );
  }

  function renderProfileFooter(isCompact: boolean, onNavigate?: () => void) {
    return (
      <div
        className="border-t p-2.5"
        style={{
          borderColor: "var(--border)",
          paddingBottom: onNavigate
            ? "max(0.75rem, env(safe-area-inset-bottom, 0px))"
            : undefined,
        }}
      >
        <div
          className={`mb-2 flex gap-1.5 ${
            isCompact ? "flex-col" : "items-center"
          }`}
        >
          {isCompact ? (
            <button
              type="button"
              onClick={() =>
                void updatePreferences({
                  uiLanguage: uiLanguage === "ja" ? "en" : "ja",
                })
              }
              title={
                uiLanguage === "ja"
                  ? "Switch UI to English"
                  : "UIを日本語に切替"
              }
              aria-label={
                uiLanguage === "ja"
                  ? "Switch UI to English"
                  : "UIを日本語に切替"
              }
              className="flex w-full items-center justify-center rounded-xl border px-1.5 py-1.5 text-[10px] font-bold transition-colors hover:border-[var(--brand)]/60"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
                color: "var(--text)",
              }}
            >
              {uiLanguage === "ja" ? "日本語" : "EN"}
            </button>
          ) : (
            <div
              className="grid flex-1 grid-cols-2 rounded-xl border p-0.5"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
              }}
              role="group"
              aria-label={uiLanguage === "ja" ? "表示言語" : "Interface language"}
            >
              {(
                [
                  { id: "ja", label: "日本語" },
                  { id: "en", label: "EN" },
                ] as const
              ).map((lang) => {
                const active = uiLanguage === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      void updatePreferences({ uiLanguage: lang.id })
                    }
                    className="rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? "var(--brand)" : "transparent",
                      color: active ? "var(--brand-text)" : "var(--text-muted)",
                    }}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          )}

          <SidebarThemeToggle compact={isCompact} uiLanguage={uiLanguage} />
        </div>
        {!user ? (
          <Link
            href="/login"
            onClick={onNavigate}
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-text)",
            }}
          >
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!isCompact && (uiLanguage === "ja" ? "ログイン" : "Sign In")}
          </Link>
        ) : (
          <div className="space-y-2">
            {/* AI Credit Meter */}
            <Link
              href="/profile"
              onClick={onNavigate}
              aria-describedby={isCompact ? creditHovercardId : undefined}
              {...(isCompact
                ? ({ interestfor: creditHovercardId } as Record<string, string>)
                : {})}
              onPointerEnter={
                isCompact ? () => showCreditHovercardFallback(120) : undefined
              }
              onPointerLeave={
                isCompact ? () => hideCreditHovercardFallback(150) : undefined
              }
              onFocus={
                isCompact ? () => showCreditHovercardFallback(0) : undefined
              }
              onBlur={
                isCompact ? () => hideCreditHovercardFallback(150) : undefined
              }
              title={
                isCompact
                  ? undefined
                  : uiLanguage === "ja"
                    ? `AIクレジット: ${formatUsd(usageSummary.totalCostUsd)} / $${usageSummary.creditLimitUsd.toFixed(2)}（残り ${formatUsd(usageSummary.remainingCreditUsd)}）`
                    : `AI Credits: ${formatUsd(usageSummary.totalCostUsd)} / $${usageSummary.creditLimitUsd.toFixed(2)} (${formatUsd(usageSummary.remainingCreditUsd)} left)`
              }
              className={`block rounded-xl border transition-colors hover:border-[var(--brand)]/60 ${
                isCompact ? "px-1.5 py-1.5 text-center" : "px-2.5 py-2"
              }`}
              style={{
                borderColor: usageSummary.creditLimitReached
                  ? "color-mix(in srgb, var(--del-text) 45%, transparent)"
                  : "var(--border)",
                backgroundColor: usageSummary.creditLimitReached
                  ? "var(--del-bg)"
                  : "var(--bg)",
              }}
            >
              {isCompact ? (
                <div className="flex flex-col items-center gap-1">
                  <Coins
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                    style={{
                      color: usageSummary.creditLimitReached
                        ? "var(--del-text)"
                        : "var(--brand)",
                    }}
                  />
                  <span
                    className="text-[10px] font-bold tabular-nums leading-none"
                    style={{
                      color: usageSummary.creditLimitReached
                        ? "var(--del-text)"
                        : "var(--text)",
                    }}
                  >
                    ${usageSummary.remainingCreditUsd.toFixed(2)}
                  </span>
                  <div
                    className="h-1 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${usageSummary.creditUsedPct}%`,
                        backgroundColor: usageSummary.creditLimitReached
                          ? "var(--del-text)"
                          : usageSummary.creditUsedPct >= 80
                            ? "#d97706"
                            : "var(--brand)",
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                    <span
                      className="inline-flex items-center gap-1 font-semibold"
                      style={{
                        color: usageSummary.creditLimitReached
                          ? "var(--del-text)"
                          : "var(--text)",
                      }}
                    >
                      <Coins
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                        style={{
                          color: usageSummary.creditLimitReached
                            ? "var(--del-text)"
                            : "var(--brand)",
                        }}
                      />
                      {uiLanguage === "ja" ? "クレジット" : "Credits"}
                    </span>
                    <span
                      className="font-semibold tabular-nums"
                      style={{
                        color: usageSummary.creditLimitReached
                          ? "var(--del-text)"
                          : "var(--text-muted)",
                      }}
                    >
                      {formatUsd(usageSummary.totalCostUsd)} / $
                      {usageSummary.creditLimitUsd.toFixed(2)}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${usageSummary.creditUsedPct}%`,
                        backgroundColor: usageSummary.creditLimitReached
                          ? "var(--del-text)"
                          : usageSummary.creditUsedPct >= 80
                            ? "#d97706"
                            : "var(--brand)",
                      }}
                    />
                  </div>
                  <div
                    className="mt-1 flex items-center justify-between text-[10px]"
                    style={{
                      color: usageSummary.creditLimitReached
                        ? "var(--del-text)"
                        : "var(--text-muted)",
                    }}
                  >
                    <span>
                      {usageSummary.creditLimitReached
                        ? uiLanguage === "ja"
                          ? "上限到達"
                          : "Limit reached"
                        : uiLanguage === "ja"
                          ? `残り $${usageSummary.remainingCreditUsd.toFixed(2)}`
                          : `$${usageSummary.remainingCreditUsd.toFixed(2)} left`}
                    </span>
                    <span className="tabular-nums">
                      {Math.round(usageSummary.creditUsedPct)}%
                    </span>
                  </div>
                </>
              )}
            </Link>

            {/* Collapsed-sidebar Credits Hovercard (native Interest Invokers + popover="hint" + CSS Anchor Positioning) */}
            {isCompact && (
              <div
                ref={creditHovercardRef}
                id={creditHovercardId}
                role="tooltip"
                {...({ popover: "hint" } as Record<string, string>)}
                onPointerEnter={() => showCreditHovercardFallback(0)}
                onPointerLeave={() => hideCreditHovercardFallback(150)}
                className="credits-hovercard w-64 rounded-2xl border p-3.5 text-left shadow-xl"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--surface)",
                  color: "var(--text)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Coins
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                      style={{
                        color: usageSummary.creditLimitReached
                          ? "var(--del-text)"
                          : "var(--brand)",
                      }}
                    />
                    <span className="font-jp-serif text-xs font-bold">
                      {uiLanguage === "ja" ? "AI クレジット" : "AI Credits"}
                    </span>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums"
                    style={{
                      backgroundColor: usageSummary.creditLimitReached
                        ? "var(--del-bg)"
                        : "var(--brand-soft)",
                      color: usageSummary.creditLimitReached
                        ? "var(--del-text)"
                        : "var(--brand)",
                    }}
                  >
                    {usageSummary.creditLimitReached
                      ? uiLanguage === "ja"
                        ? "上限到達"
                        : "Limit reached"
                      : `${Math.round(usageSummary.creditUsedPct)}%`}
                  </span>
                </div>

                <div className="mt-2.5 flex items-baseline justify-between gap-2">
                  <span className="text-base font-bold tabular-nums">
                    {formatUsd(usageSummary.totalCostUsd)}
                  </span>
                  <span
                    className="text-[11px] font-medium tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    / ${usageSummary.creditLimitUsd.toFixed(2)}
                  </span>
                </div>

                <div
                  className="mt-1.5 h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--surface-muted)" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${usageSummary.creditUsedPct}%`,
                      backgroundColor: usageSummary.creditLimitReached
                        ? "var(--del-text)"
                        : usageSummary.creditUsedPct >= 80
                          ? "#d97706"
                          : "var(--brand)",
                    }}
                  />
                </div>

                <div
                  className="mt-1.5 flex items-center justify-between text-[11px]"
                  style={{
                    color: usageSummary.creditLimitReached
                      ? "var(--del-text)"
                      : "var(--text-muted)",
                  }}
                >
                  <span>
                    {usageSummary.creditLimitReached
                      ? uiLanguage === "ja"
                        ? "新規AI生成は一時停止中"
                        : "New AI requests paused"
                      : uiLanguage === "ja"
                        ? `残り ${formatUsd(usageSummary.remainingCreditUsd)}`
                        : `${formatUsd(usageSummary.remainingCreditUsd)} remaining`}
                  </span>
                  <span className="tabular-nums">
                    {usageSummary.totalRequests.toLocaleString()}{" "}
                    {uiLanguage === "ja" ? "回" : "calls"}
                  </span>
                </div>

                <div
                  className="mt-2.5 grid grid-cols-2 gap-1.5 border-t pt-2.5 text-[11px]"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div
                    className="rounded-lg border px-2 py-1.5"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  >
                    <div
                      className="text-[10px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {uiLanguage === "ja" ? "合計トークン" : "Total tokens"}
                    </div>
                    <div className="mt-0.5 font-bold tabular-nums">
                      {usageSummary.totalTokens.toLocaleString()}
                    </div>
                  </div>
                  <div
                    className="rounded-lg border px-2 py-1.5"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  >
                    <div
                      className="text-[10px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {uiLanguage === "ja" ? "残りクレジット" : "Remaining"}
                    </div>
                    <div className="mt-0.5 font-bold tabular-nums">
                      {formatUsd(usageSummary.remainingCreditUsd)}
                    </div>
                  </div>
                </div>

                {usageSummary.byModel.length > 0 && (
                  <div
                    className="mt-2.5 space-y-1 border-t pt-2 text-[10px]"
                    style={{ borderColor: "var(--border)" }}
                  >
                    {usageSummary.byModel.slice(0, 3).map((m) => (
                      <div
                        key={m.model}
                        className="flex items-center justify-between gap-2"
                      >
                        <span
                          className="truncate font-mono"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {m.model}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {formatUsd(m.costUsd)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <p
                  className="mt-2.5 border-t pt-2 text-[10px]"
                  style={{
                    borderColor: "var(--border)",
                    color: "var(--text-muted)",
                  }}
                >
                  {uiLanguage === "ja"
                    ? "クリックしてプロフィールで詳細を確認"
                    : "Click badge to view full breakdown in Profile"}
                </p>
              </div>
            )}

            <Link
              href="/profile"
              onClick={onNavigate}
              aria-current={pathname === "/profile" ? "page" : undefined}
              title={
                user
                  ? `${user.name} · Lv.${levelInfo.level} (${user.xp} XP)`
                  : t.nav.profileTitle
              }
              className={`flex items-center rounded-xl border transition-colors ${
                isCompact
                  ? "flex-col justify-center gap-1 px-1 py-2"
                  : "gap-2.5 px-2.5 py-2"
              }`}
              style={{
                borderColor:
                  pathname === "/profile" ? "var(--brand)" : "var(--border)",
                backgroundColor:
                  pathname === "/profile" ? "var(--brand-soft)" : "var(--bg)",
                color: pathname === "/profile" ? "var(--brand)" : "var(--text)",
              }}
            >
              <JapaneseAvatar avatar={user?.avatarUrl} className="h-7 w-7" />

              {isCompact ? (
                <span className="text-[10px] font-bold">Lv.{levelInfo.level}</span>
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">
                    {user?.name || t.nav.profileTitle}
                  </div>
                  <div
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Lv.{levelInfo.level} · {user?.xp ?? 0} XP
                  </div>
                  <div
                    className="mt-1 h-1 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${levelInfo.pct}%`,
                        backgroundColor: "var(--brand)",
                      }}
                    />
                  </div>
                </div>
              )}
            </Link>
          </div>
        )}
      </div>
    );
  }

  if (pathname === "/login") {
    return <main className="min-h-screen">{children}</main>;
  }

  const isSignedIn = Boolean(user) || (loading && initialSignedIn);
  if (pathname === "/welcome" || (pathname === "/" && !isSignedIn)) {
    return <div className="min-h-screen">{children}</div>;
  }

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Sidebar"
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] duration-200 md:flex ${
          collapsed ? "w-[4.25rem]" : "w-56"
        }`}
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--surface)",
        }}
      >
        <div
          className="h-0.5 w-full shrink-0"
          style={{ backgroundColor: "var(--brand)" }}
        />

        <div
          className={`flex items-center border-b px-3 py-3 ${
            collapsed ? "flex-col gap-2" : "justify-between gap-2"
          }`}
          style={{ borderColor: "var(--border)" }}
        >
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2 whitespace-nowrap"
            title="言の葉 Kotonoha"
          >
            <ToriiSunLogo className="h-8 w-8 shrink-0" />
            {!collapsed && (
              <span className="font-jp-serif truncate text-base font-bold tracking-wider">
                言の葉
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            title={toggleLabel}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--bg)",
              color: "var(--text-muted)",
            }}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {renderNavList(collapsed)}
        {renderProfileFooter(collapsed)}
      </aside>

      {/* Mobile Top Header with Sidebar Drawer Trigger */}
      <header
        className="safe-top-header sticky top-0 z-20 border-b backdrop-blur-md md:hidden"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "color-mix(in srgb, var(--bg) 92%, transparent)",
        }}
      >
        <div className="h-0.5 w-full" style={{ backgroundColor: "var(--brand)" }} />
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={openMobileLabel}
              aria-expanded={mobileOpen}
              aria-controls="mobile-sidebar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
              }}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <ToriiSunLogo className="h-8 w-8 shrink-0" />
              <span className="font-jp-serif text-base font-bold tracking-wider">
                言の葉
              </span>
            </Link>
          </div>

          <Link
            href="/profile"
            aria-current={pathname === "/profile" ? "page" : undefined}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors"
            style={{
              borderColor:
                pathname === "/profile" ? "var(--brand)" : "var(--border)",
              backgroundColor:
                pathname === "/profile" ? "var(--brand-soft)" : "var(--surface)",
              color: pathname === "/profile" ? "var(--brand)" : "var(--text)",
            }}
            title={user ? `${user.name} · ${user.xp} XP` : t.nav.profileTitle}
          >
            {user ? (
              <JapaneseAvatar avatar={user.avatarUrl} className="h-5 w-5" />
            ) : (
              <User className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Lv.{levelInfo.level}</span>
          </Link>
        </div>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile sidebar"
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label={closeMobileLabel}
            onClick={() => setMobileOpen(false)}
            className="animate-backdrop-fade fixed inset-0 bg-black/35 backdrop-blur-[1px]"
          />

          {/* Drawer Panel */}
          <aside
            id="mobile-sidebar"
            className="animate-drawer-slide safe-top-header fixed inset-y-0 left-0 z-50 flex w-64 max-w-[82dvw] flex-col border-r shadow-xl"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
            }}
          >
            <div
              className="h-0.5 w-full shrink-0"
              style={{ backgroundColor: "var(--brand)" }}
            />
            <div
              className="flex items-center justify-between gap-2 border-b px-3 py-3"
              style={{ borderColor: "var(--border)" }}
            >
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 whitespace-nowrap"
              >
                <ToriiSunLogo className="h-8 w-8 shrink-0" />
                <span className="font-jp-serif text-base font-bold tracking-wider">
                  言の葉
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={closeMobileLabel}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                  color: "var(--text-muted)",
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {renderNavList(false, () => setMobileOpen(false))}
            {renderProfileFooter(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="min-w-0 flex-1">
        <div
          key={pathname}
          className="animate-fade-up mx-auto max-w-4xl px-3.5 pt-4 pb-10 sm:px-6 sm:py-6 md:px-8 md:py-8 md:pb-12"
        >
          {children}
        </div>
      </main>
    </div>
  );
}
