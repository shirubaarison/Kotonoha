import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, type UserRow } from "@/db/schema";
import {
  DEFAULT_JAPANESE_AVATAR,
  isValidAvatarValue,
  toAvatarValue,
} from "./avatars";
import { auth } from "./better-auth";

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Authentication required") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export function isUnauthorizedError(err: unknown): err is UnauthorizedError {
  return (
    err instanceof UnauthorizedError ||
    (typeof err === "object" &&
      err !== null &&
      "status" in err &&
      (err as { status?: unknown }).status === 401)
  );
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function getAppUrl(): string {
  return (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

/**
 * Finds or provisions the Kotonoha domain `users` row linked to a Better Auth user.
 */
export async function syncAppUser(authUserData: {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
}): Promise<UserRow> {
  // 1. Lookup by Better Auth user id
  const [byAuthId] = await db
    .select()
    .from(users)
    .where(eq(users.authUserId, authUserData.id))
    .limit(1);

  if (byAuthId) {
    return byAuthId;
  }

  // 2. Link existing user by email (preserves prior Google/local progress if email matches)
  const [byEmail] = await db
    .select()
    .from(users)
    .where(eq(users.email, authUserData.email))
    .limit(1);

  if (byEmail) {
    const [linked] = await db
      .update(users)
      .set({
        authUserId: authUserData.id,
        name: authUserData.name || byEmail.name,
        avatarUrl: isValidAvatarValue(byEmail.avatarUrl || "")
          ? byEmail.avatarUrl
          : toAvatarValue(DEFAULT_JAPANESE_AVATAR),
        isLocalDefault: false,
      })
      .where(eq(users.id, byEmail.id))
      .returning();
    return linked;
  }

  // 3. Provision a fresh Kotonoha learner profile
  const [created] = await db
    .insert(users)
    .values({
      authUserId: authUserData.id,
      email: authUserData.email,
      name: authUserData.name || authUserData.email.split("@")[0] || "Learner",
      avatarUrl: toAvatarValue(DEFAULT_JAPANESE_AVATAR),
      isLocalDefault: false,
      uiLanguage: "ja",
      showFurigana: true,
      defaultRegister: "teineigo",
      ttsVoice: "Kore",
      partnerVoice: "Aoede",
    })
    .returning();

  return created;
}

/**
 * Returns the authenticated Kotonoha user for the current request, or null if signed out.
 */
export async function getSessionUser(): Promise<UserRow | null> {
  try {
    const reqHeaders = await headers();
    const session = await auth.api.getSession({ headers: reqHeaders });
    if (!session?.user) return null;

    return await syncAppUser({
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      image: session.user.image,
    });
  } catch {
    return null;
  }
}

/**
 * Returns the authenticated user or throws UnauthorizedError (HTTP 401).
 */
export async function requireUser(): Promise<UserRow> {
  const user = await getSessionUser();
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}

/**
 * Backwards-compatible alias for API routes — now strictly requires authentication.
 */
export async function getCurrentUser(): Promise<UserRow> {
  return requireUser();
}
