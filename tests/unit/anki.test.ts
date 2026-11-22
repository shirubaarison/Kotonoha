import { describe, expect, it } from "vitest";
import {
  buildAnkiTsv,
  formatNoteForAnki,
  formatSrsCardForAnki,
  furiganaToHtmlRuby,
} from "@/lib/anki";
import type { NoteRow, SrsCardRow } from "@/db/schema";

describe("Anki integration formatting & TSV export", () => {
  it("converts {漢字|かんじ} markup into safe HTML <ruby> tags", () => {
    const html = furiganaToHtmlRuby(
      "ウェブサイトを自作しました",
      "ウェブサイトを{自作|じさく}しました"
    );
    expect(html).toBe("ウェブサイトを<ruby>自作<rt>じさく</rt></ruby>しました");
  });

  it("formats an SRS card for production review and builds valid Anki TSV", () => {
    const card: SrsCardRow = {
      id: "00000000-0000-0000-0000-000000000010",
      userId: null,
      entryId: null,
      language: "ja",
      register: "teineigo",
      userAttempt: "いい感じでした",
      naturalExpression: "いい出来栄えです",
      furigana: "いい{出来栄|できば}えです",
      meaning: "It turned out great",
      usageNote: "出来栄え is natural for a finished result.",
      errorTag: "natural-collocation",
      clozeSentence: null,
      clozeHintJa: null,
      exampleSentence: null,
      due: new Date(),
      stability: 0,
      difficulty: 0,
      scheduledDays: 0,
      learningSteps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
      lastReview: null,
      createdAt: new Date(),
    };

    const payload = formatSrsCardForAnki(card);
    expect(payload.front).toContain("It turned out great");
    expect(payload.back).toContain("<ruby>出来栄<rt>できば</rt></ruby>");
    expect(payload.tags).toEqual([
      "kotonoha",
      "output-srs",
      "teineigo",
      "natural-collocation",
    ]);

    const tsv = buildAnkiTsv([payload], "言の葉::Output");
    expect(tsv).toContain("#separator:tab\n#html:true\n#deck:言の葉::Output\n#tags column:3\n");
    expect(tsv).toContain("kotonoha output-srs teineigo natural-collocation");
  });

  it("formats a Note into an Anki card", () => {
    const note: NoteRow = {
      id: "00000000-0000-0000-0000-000000000011",
      userId: null,
      quote: "角を立てずに断る",
      body: "Politely decline without friction",
      sourcePath: "/",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const payload = formatNoteForAnki(note);
    expect(payload.front).toContain("Politely decline without friction");
    expect(payload.back).toContain("角を立てずに断る");
    expect(payload.tags).toEqual(["kotonoha", "note"]);
  });
});
