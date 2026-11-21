"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { sanitizeRedirectPath } from "@/lib/security";
import { ToriiSunLogo } from "./JapaneseMotifs";

interface AuthFormProps {
  googleOAuthEnabled: boolean;
  nextPath: string;
}

export function AuthForm({ googleOAuthEnabled, nextPath }: AuthFormProps) {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeNext = sanitizeRedirectPath(nextPath, "/");

  async function handleGoogleSignIn() {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await authClient.signIn.social({
        provider: "google",
        callbackURL: safeNext,
      });
      if (res?.error) {
        setError(res.error.message || "Googleログインに失敗しました。");
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Googleログインに失敗しました。"
      );
      setGoogleLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md flex-col justify-center px-4 py-10">
      <div className="washi-card animate-fade-in rounded-2xl p-6 sm:p-8">
        {/* Brand Header */}
        <Link
          href="/"
          className="flex flex-col items-center text-center transition-opacity hover:opacity-85"
        >
          <ToriiSunLogo className="h-12 w-12" />
          <h1 className="font-jp-serif mt-3 text-2xl font-bold tracking-tight text-[var(--text)]">
            言の葉{" "}
            <span className="text-base font-medium text-[var(--text-muted)]">
              Kotonoha
            </span>
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            日本語アウトプット・会話スタジオ
          </p>
        </Link>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[var(--del-text)]/30 bg-[var(--del-bg)] px-3.5 py-2.5 text-xs text-[var(--del-text)]"
          >
            {error}
          </div>
        )}

        {/* Google OAuth Sign-In */}
        <div className="mt-6">
          {googleOAuthEnabled ? (
            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleSignIn}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-semibold text-[var(--text)] shadow-xs transition-colors hover:border-[var(--brand)]/60 disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>Googleで続ける / Continue with Google</span>
            </button>
          ) : (
            <div
              role="alert"
              className="rounded-xl border border-[var(--del-text)]/30 bg-[var(--del-bg)] px-3.5 py-3 text-center text-xs text-[var(--del-text)]"
            >
              Google OAuth is not configured (`GOOGLE_CLIENT_ID` /
              `GOOGLE_CLIENT_SECRET`).
            </div>
          )}
        </div>

        {/* Public Blog Link */}
        <div className="mt-6 border-t border-[var(--border)] pt-4 text-center">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            ログインせずに読み物（ブログ）を見る
          </Link>
        </div>
      </div>
    </div>
  );
}
