import { z } from "zod";

export const LanguageSchema = z.enum(["en", "ja"]);
export const WritingModeSchema = z.enum(["prompt", "react", "free"]);

export const REGISTERS: Record<
  "en" | "ja",
  Array<{ id: string; label: string; hint: string }>
> = {
  en: [
    { id: "casual", label: "Casual", hint: "Friends, Reddit, chat" },
    { id: "neutral", label: "Neutral", hint: "Clear everyday English" },
    { id: "professional", label: "Professional", hint: "Work Slack, emails, docs" },
  ],
  ja: [
    { id: "tameguchi", label: "タメ口", hint: "Casual / friends" },
    { id: "teineigo", label: "丁寧語", hint: "Polite (です・ます)" },
    { id: "keigo", label: "敬語", hint: "Business / formal" },
  ],
};

// 1. Prompt Generation
export const PromptResultSchema = z.object({
  prompt: z.string(),
  furigana: z.string().optional().default(""),
  targetWords: z.array(z.string()).default([]),
  hint: z.string().optional().default(""),
});
export type PromptResult = z.infer<typeof PromptResultSchema>;

export const PromptResultJsonSchema = {
  type: "object",
  properties: {
    prompt: { type: "string" },
    furigana: { type: "string" },
    targetWords: { type: "array", items: { type: "string" } },
    hint: { type: "string" },
  },
  required: ["prompt", "furigana", "targetWords", "hint"],
};

// 2. Writing Analysis
export const AnalysisResultSchema = z.object({
  minimalFix: z.string(),
  minimalFixFurigana: z.string().optional().default(""),
  nativeRewrite: z.string(),
  nativeRewriteFurigana: z.string().optional().default(""),
  altRegisters: z
    .array(
      z.object({
        register: z.string(),
        label: z.string(),
        text: z.string(),
        furigana: z.string().optional().default(""),
      })
    )
    .default([]),
  notes: z
    .array(
      z.object({
        title: z.string(),
        explanation: z.string(),
      })
    )
    .default([]),
  errorTags: z.array(z.string()).default([]),
  extractedGaps: z
    .array(
      z.object({
        userAttempt: z.string(),
        naturalExpression: z.string(),
        furigana: z.string().optional().default(""),
        meaning: z.string(),
        usageNote: z.string(),
        errorTag: z.string(),
      })
    )
    .default([]),
  recallTarget: z.string().optional().default(""),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

export const AnalysisResultJsonSchema = {
  type: "object",
  properties: {
    minimalFix: { type: "string" },
    minimalFixFurigana: { type: "string" },
    nativeRewrite: { type: "string" },
    nativeRewriteFurigana: { type: "string" },
    altRegisters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          register: { type: "string" },
          label: { type: "string" },
          text: { type: "string" },
          furigana: { type: "string" },
        },
        required: ["register", "label", "text", "furigana"],
      },
    },
    notes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          explanation: { type: "string" },
        },
        required: ["title", "explanation"],
      },
    },
    errorTags: { type: "array", items: { type: "string" } },
    extractedGaps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userAttempt: { type: "string" },
          naturalExpression: { type: "string" },
          furigana: { type: "string" },
          meaning: { type: "string" },
          usageNote: { type: "string" },
          errorTag: { type: "string" },
        },
        required: [
          "userAttempt",
          "naturalExpression",
          "furigana",
          "meaning",
          "usageNote",
          "errorTag",
        ],
      },
    },
    recallTarget: { type: "string" },
  },
  required: [
    "minimalFix",
    "minimalFixFurigana",
    "nativeRewrite",
    "nativeRewriteFurigana",
    "altRegisters",
    "notes",
    "errorTags",
    "extractedGaps",
    "recallTarget",
  ],
};

// 3. SRS Production Exercise
export const SrsExerciseSchema = z.object({
  scenario: z.string(),
  cue: z.string(),
});
export type SrsExercise = z.infer<typeof SrsExerciseSchema>;

export const SrsExerciseJsonSchema = {
  type: "object",
  properties: {
    scenario: { type: "string" },
    cue: { type: "string" },
  },
  required: ["scenario", "cue"],
};

// 4. SRS Attempt Grading
export const SrsGradeSchema = z.object({
  passed: z.boolean(),
  suggestedRating: z.enum(["again", "hard", "good", "easy"]),
  feedback: z.string(),
  betterVersion: z.string(),
  betterVersionFurigana: z.string().optional().default(""),
});
export type SrsGrade = z.infer<typeof SrsGradeSchema>;

export const SrsGradeJsonSchema = {
  type: "object",
  properties: {
    passed: { type: "boolean" },
    suggestedRating: {
      type: "string",
      enum: ["again", "hard", "good", "easy"],
    },
    feedback: { type: "string" },
    betterVersion: { type: "string" },
    betterVersionFurigana: { type: "string" },
  },
  required: [
    "passed",
    "suggestedRating",
    "feedback",
    "betterVersion",
    "betterVersionFurigana",
  ],
};

// 5. Roleplay Turn (In-character reply + subtle inline coaching)
export const RoleplayTurnSchema = z.object({
  characterReply: z.string(),
  characterReplyFurigana: z.string().optional().default(""),
  isNatural: z.boolean(),
  naturalAlternative: z.string(),
  naturalAlternativeFurigana: z.string().optional().default(""),
  quickTip: z.string(),
  readyToWrapUp: z.boolean().optional().default(false),
});
export type RoleplayTurnResult = z.infer<typeof RoleplayTurnSchema>;

export const RoleplayTurnJsonSchema = {
  type: "object",
  properties: {
    characterReply: { type: "string" },
    characterReplyFurigana: { type: "string" },
    isNatural: { type: "boolean" },
    naturalAlternative: { type: "string" },
    naturalAlternativeFurigana: { type: "string" },
    quickTip: { type: "string" },
    readyToWrapUp: { type: "boolean" },
  },
  required: [
    "characterReply",
    "characterReplyFurigana",
    "isNatural",
    "naturalAlternative",
    "naturalAlternativeFurigana",
    "quickTip",
    "readyToWrapUp",
  ],
};

// 6. Roleplay Post-Mortem Review
export const RoleplayReviewSchema = z.object({
  overallFeedback: z.string(),
  registerScore: z.string(),
  turnHighlights: z
    .array(
      z.object({
        userLine: z.string(),
        nativeLine: z.string(),
        nativeLineFurigana: z.string().optional().default(""),
        note: z.string(),
      })
    )
    .default([]),
  errorTags: z.array(z.string()).default([]),
  extractedGaps: z
    .array(
      z.object({
        userAttempt: z.string(),
        naturalExpression: z.string(),
        furigana: z.string().optional().default(""),
        meaning: z.string(),
        usageNote: z.string(),
        errorTag: z.string(),
      })
    )
    .default([]),
});
export type RoleplayReviewResult = z.infer<typeof RoleplayReviewSchema>;

// 7. SNS / LINE Chat Turn
export const SnsTurnSchema = z.object({
  partnerBubbles: z.array(z.string()).min(1).max(3),
  userMessageNatural: z.boolean(),
  snsTip: z.string(),
  naturalLineAlternative: z.string().optional().default(""),
  readyToWrapUp: z.boolean().default(false),
});
export type SnsTurnResult = z.infer<typeof SnsTurnSchema>;

// 8. 100% Japanese Cloze Flashcard Context (generated once per card)
export const SrsClozeSchema = z.object({
  clozeSentence: z.string(),
  clozeHintJa: z.string(),
  exampleSentence: z.string(),
});
export type SrsClozeResult = z.infer<typeof SrsClozeSchema>;

export const SrsClozeJsonSchema = {
  type: "object",
  properties: {
    clozeSentence: { type: "string" },
    clozeHintJa: { type: "string" },
    exampleSentence: { type: "string" },
  },
  required: ["clozeSentence", "clozeHintJa", "exampleSentence"],
};

// 9. Japanese Tutor Chat Reply
export const TutorReplySchema = z.object({
  offTopic: z.boolean().optional().default(false),
  explanation: z.string(),
  examples: z
    .array(
      z.object({
        jp: z.string(),
        furigana: z.string().optional().default(""),
        note: z.string().optional().default(""),
      })
    )
    .max(3)
    .default([]),
  followUps: z.array(z.string()).max(3).default([]),
});
export type TutorReplyResult = z.infer<typeof TutorReplySchema>;

// 10. Live Conversation Finish Payload (strictly bounded; cost is server-derived)
export const LiveFinishPayloadSchema = z.object({
  liveSessionId: z.string().uuid(),
  messages: z
    .array(
      z.object({
        role: z.enum(["partner", "user"]),
        text: z.string().max(1000),
      })
    )
    .max(80)
    .optional()
    .default([]),
});

export const TutorReplyJsonSchema = {
  type: "object",
  properties: {
    offTopic: { type: "boolean" },
    explanation: { type: "string" },
    examples: {
      type: "array",
      items: {
        type: "object",
        properties: {
          jp: { type: "string" },
          furigana: { type: "string" },
          note: { type: "string" },
        },
        required: ["jp", "furigana", "note"],
      },
    },
    followUps: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["offTopic", "explanation", "examples", "followUps"],
};

export const SnsTurnJsonSchema = {
  type: "object",
  properties: {
    partnerBubbles: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 3,
    },
    userMessageNatural: { type: "boolean" },
    snsTip: { type: "string" },
    naturalLineAlternative: { type: "string" },
    readyToWrapUp: { type: "boolean" },
  },
  required: [
    "partnerBubbles",
    "userMessageNatural",
    "snsTip",
    "naturalLineAlternative",
    "readyToWrapUp",
  ],
};

export const RoleplayReviewJsonSchema = {
  type: "object",
  properties: {
    overallFeedback: { type: "string" },
    registerScore: { type: "string" },
    turnHighlights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userLine: { type: "string" },
          nativeLine: { type: "string" },
          nativeLineFurigana: { type: "string" },
          note: { type: "string" },
        },
        required: ["userLine", "nativeLine", "nativeLineFurigana", "note"],
      },
    },
    errorTags: { type: "array", items: { type: "string" } },
    extractedGaps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userAttempt: { type: "string" },
          naturalExpression: { type: "string" },
          furigana: { type: "string" },
          meaning: { type: "string" },
          usageNote: { type: "string" },
          errorTag: { type: "string" },
        },
        required: [
          "userAttempt",
          "naturalExpression",
          "furigana",
          "meaning",
          "usageNote",
          "errorTag",
        ],
      },
    },
  },
  required: [
    "overallFeedback",
    "registerScore",
    "turnHighlights",
    "errorTags",
    "extractedGaps",
  ],
};

// 7. Custom Roleplay Scenario Opener
export const CustomScenarioSchema = z.object({
  title: z.string(),
  partnerRole: z.string(),
  setting: z.string(),
  userGoal: z.string(),
  openingLine: z.string(),
  openingLineFurigana: z.string().optional().default(""),
});
export type CustomScenarioResult = z.infer<typeof CustomScenarioSchema>;

export const CustomScenarioJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    partnerRole: { type: "string" },
    setting: { type: "string" },
    userGoal: { type: "string" },
    openingLine: { type: "string" },
    openingLineFurigana: { type: "string" },
  },
  required: [
    "title",
    "partnerRole",
    "setting",
    "userGoal",
    "openingLine",
    "openingLineFurigana",
  ],
};
