import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS } from "../../next.config";
import { buildAnkiTsv, furiganaToHtmlRuby } from "@/lib/anki";
import { checkRateLimit } from "@/lib/redis";
import {
  isUuid,
  neutralizeFormulaCell,
  sanitizeRedirectPath,
} from "@/lib/security";

describe("OWASP Top 10 defensive controls", () => {
  describe("A01 — Open Redirect & UUID parameter validation", () => {
    it("blocks protocol-relative, external, backslash, and control-char redirects", () => {
      expect(sanitizeRedirectPath("//evil.example/phish")).toBe("/");
      expect(sanitizeRedirectPath("https://evil.example")).toBe("/");
      expect(sanitizeRedirectPath("/\\evil.example")).toBe("/");
      expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
      expect(sanitizeRedirectPath("/login\r\nSet-Cookie: a=b")).toBe("/");
    });

    it("preserves safe same-origin relative paths with query strings", () => {
      expect(sanitizeRedirectPath("/practice?tab=diary")).toBe(
        "/practice?tab=diary"
      );
      expect(sanitizeRedirectPath("/blog/izakaya-etiquette")).toBe(
        "/blog/izakaya-etiquette"
      );
    });

    it("rejects non-UUID route params such as SQL-like or traversal strings", () => {
      expect(isUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
      expect(isUuid("' OR 1=1 --")).toBe(false);
      expect(isUuid("../../etc/passwd")).toBe(false);
      expect(isUuid("")).toBe(false);
    });
  });

  describe("A03 — XSS & Spreadsheet/TSV Formula Injection", () => {
    it("escapes HTML/script tags inside furigana ruby rendering", () => {
      const html = furiganaToHtmlRuby(
        "<script>alert(1)</script>",
        "{<img src=x onerror=alert(1)>|<b>bad</b>}"
      );
      expect(html).not.toContain("<script>");
      expect(html).not.toContain("<img");
      expect(html).not.toContain("<b>");
      expect(html).toContain("&lt;img");
    });

    it("neutralizes spreadsheet formula prefixes in TSV cells and deck names", () => {
      expect(neutralizeFormulaCell("=HYPERLINK(\"http://evil\")")).toBe(
        "'=HYPERLINK(\"http://evil\")"
      );
      expect(neutralizeFormulaCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
      expect(neutralizeFormulaCell("-1+1")).toBe("'-1+1");
      expect(neutralizeFormulaCell("@SUM(1,2)")).toBe("'@SUM(1,2)");

      const tsv = buildAnkiTsv(
        [
          {
            front: "=CMD|' /C calc'!A0",
            back: "+2+3",
            tags: ["=tag", "safe"],
          },
        ],
        "=EvilDeck\n#html:false"
      );
      expect(tsv).toContain("#deck:'=EvilDeck #html:false");
      expect(tsv).toContain("'=CMD|' /C calc'!A0\t'+2+3\t'=tag safe");
    });
  });

  describe("A04 — Rate limiting", () => {
    it("enforces fixed-window limits and blocks requests past the threshold", async () => {
      const key = `test:rl:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      const r1 = await checkRateLimit(key, 2, 60);
      const r2 = await checkRateLimit(key, 2, 60);
      const r3 = await checkRateLimit(key, 2, 60);

      expect(r1.allowed).toBe(true);
      expect(r2.allowed).toBe(true);
      expect(r3.allowed).toBe(false);
      expect(r3.remaining).toBe(0);
    });
  });

  describe("A05 — HTTP Security Headers", () => {
    it("defines core OWASP security headers in next.config.ts", () => {
      const headerMap = new Map(SECURITY_HEADERS.map((h) => [h.key, h.value]));
      expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headerMap.get("X-Frame-Options")).toBe("DENY");
      expect(headerMap.get("Referrer-Policy")).toBe(
        "strict-origin-when-cross-origin"
      );
      expect(headerMap.get("Strict-Transport-Security")).toContain("max-age=");
      expect(headerMap.get("Content-Security-Policy")).toContain(
        "frame-ancestors 'none'"
      );
      expect(headerMap.get("Content-Security-Policy")).toContain(
        "object-src 'none'"
      );
    });
  });
});
