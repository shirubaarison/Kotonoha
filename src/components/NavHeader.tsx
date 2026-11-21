"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  MessagesSquare,
  PenLine,
  BookOpen,
  Repeat,
  StickyNote,
  History,
  User,
} from "lucide-react";
import { ToriiSunLogo } from "./JapaneseMotifs";
import { JapaneseAvatar } from "./JapaneseAvatar";
import { useUser } from "./UserProvider";

export function NavHeader() {
  const pathname = usePathname();
  const { user, levelInfo, t } = useUser();
  const [dueCount, setDueCount] = useState<number | null>(null);

  useEffect(() => {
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
  }, [pathname]);

  const navItems = [
    { href: "/roleplay", label: t.nav.roleplay, icon: MessagesSquare },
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

  return (
    <>
      <header
        className="safe-top-header sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "color-mix(in srgb, var(--bg) 92%, transparent)",
        }}
      >
        {/* Subtle vermilion top accent line */}
        <div className="h-0.5 w-full" style={{ backgroundColor: "var(--brand)" }} />

        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-3.5 py-2 sm:px-6 sm:py-2.5">
          <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <ToriiSunLogo className="h-8 w-8 shrink-0" />
            <span className="font-jp-serif text-base font-bold tracking-wider">
              言の葉
            </span>
          </Link>

          {/* Desktop inline navigation */}
          <nav
            className="hidden min-w-0 items-center gap-1 md:flex"
            aria-label="Main navigation"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: active ? "var(--brand-soft)" : "transparent",
                    color: active ? "var(--brand)" : "var(--text-muted)",
                    boxShadow: active ? "inset 0 -2px 0 var(--brand)" : "none",
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold"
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

      {/* Mobile thumb-zone bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md md:hidden"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "color-mix(in srgb, var(--surface) 95%, transparent)",
        }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-6 gap-0.5 pt-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="relative flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-semibold transition-colors"
                style={{
                  color: active ? "var(--brand)" : "var(--text-muted)",
                  backgroundColor: active ? "var(--brand-soft)" : "transparent",
                }}
              >
                {active && (
                  <span
                    className="absolute top-0 h-0.5 w-6 rounded-full"
                    style={{ backgroundColor: "var(--brand)" }}
                    aria-hidden="true"
                  />
                )}
                <span className="relative">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className="absolute -right-2.5 -top-1.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[9px] font-bold"
                      style={{
                        backgroundColor: "var(--brand)",
                        color: "var(--brand-text)",
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate leading-tight">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
