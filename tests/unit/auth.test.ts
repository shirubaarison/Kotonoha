import { describe, expect, it } from "vitest";
import {
  isGoogleOAuthConfigured,
  isUnauthorizedError,
  UnauthorizedError,
} from "@/lib/auth";

describe("auth helpers", () => {
  it("recognizes UnauthorizedError instances and 401-shaped errors", () => {
    const err = new UnauthorizedError();
    expect(err.status).toBe(401);
    expect(isUnauthorizedError(err)).toBe(true);
    expect(isUnauthorizedError({ status: 401 })).toBe(true);
    expect(isUnauthorizedError(new Error("boom"))).toBe(false);
    expect(isUnauthorizedError(null)).toBe(false);
  });

  it("reports Google OAuth configuration from env vars", () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
    try {
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_SECRET;
      expect(isGoogleOAuthConfigured()).toBe(false);

      process.env.GOOGLE_CLIENT_ID = "test-id";
      process.env.GOOGLE_CLIENT_SECRET = "test-secret";
      expect(isGoogleOAuthConfigured()).toBe(true);
    } finally {
      if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prevId;
      if (prevSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
      else process.env.GOOGLE_CLIENT_SECRET = prevSecret;
    }
  });
});
