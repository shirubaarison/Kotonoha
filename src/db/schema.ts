import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  real,
  integer,
  boolean,
} from "drizzle-orm/pg-core";

export type Language = "en" | "ja";
export type WritingMode = "prompt" | "react" | "free";
export type Modality = "writing" | "speaking";

export interface AltRegisterRewrite {
  register: string;
  label: string;
  text: string;
  furigana?: string;
}

export interface FeedbackNote {
  title: string;
  explanation: string;
}

export interface ExtractedGap {
  id: string;
  userAttempt: string;
  naturalExpression: string;
  furigana?: string;
  meaning: string;
  usageNote: string;
  errorTag: string;
}

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  authUserId: text("auth_user_id").unique(),
  googleId: text("google_id").unique(),
  email: text("email").unique(),
  name: text("name").notNull().default("Learner"),
  avatarUrl: text("avatar_url"),
  isLocalDefault: boolean("is_local_default").notNull().default(false),
  // Preferences
  uiLanguage: text("ui_language").$type<Language>().notNull().default("ja"),
  showFurigana: boolean("show_furigana").notNull().default(true),
  defaultRegister: text("default_register").notNull().default("teineigo"),
  ttsVoice: text("tts_voice").notNull().default("Kore"),
  partnerVoice: text("partner_voice").notNull().default("Aoede"),
  pregenerateAudio: boolean("pregenerate_audio").notNull().default(true),
  // Per-user AI credit cap override in USD (null = use USER_CREDIT_LIMIT_USD default)
  creditLimitUsd: real("credit_limit_usd"),
  // Progress & XP
  xp: integer("xp").notNull().default(0),
  streakDays: integer("streak_days").notNull().default(0),
  lastActiveDate: text("last_active_date"),
  totalCharsWritten: integer("total_chars_written").notNull().default(0),
  totalEntries: integer("total_entries").notNull().default(0),
  totalRoleplayTurns: integer("total_roleplay_turns").notNull().default(0),
  totalSrsReviews: integer("total_srs_reviews").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const xpEvents = pgTable("xp_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // "write" | "recall" | "roleplay_turn" | "roleplay_finish" | "srs_review"
  amount: integer("amount").notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const writingEntries = pgTable("writing_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  modality: text("modality").$type<Modality>().notNull().default("writing"),
  language: text("language").$type<Language>().notNull(),
  register: text("register").notNull(),
  mode: text("mode").$type<WritingMode>().notNull(),
  promptText: text("prompt_text"),
  sourceInput: text("source_input"),
  targetWords: jsonb("target_words").$type<string[]>().notNull().default([]),
  userText: text("user_text").notNull(),
  minimalFix: text("minimal_fix").notNull(),
  minimalFixFurigana: text("minimal_fix_furigana"),
  nativeRewrite: text("native_rewrite").notNull(),
  nativeRewriteFurigana: text("native_rewrite_furigana"),
  altRegisters: jsonb("alt_registers")
    .$type<AltRegisterRewrite[]>()
    .notNull()
    .default([]),
  notes: jsonb("notes").$type<FeedbackNote[]>().notNull().default([]),
  errorTags: jsonb("error_tags").$type<string[]>().notNull().default([]),
  extractedGaps: jsonb("extracted_gaps")
    .$type<ExtractedGap[]>()
    .notNull()
    .default([]),
  recallTarget: text("recall_target"),
  recallAttempt: text("recall_attempt"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const srsCards = pgTable("srs_cards", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  entryId: uuid("entry_id").references(() => writingEntries.id, {
    onDelete: "set null",
  }),
  language: text("language").$type<Language>().notNull(),
  register: text("register").notNull(),
  userAttempt: text("user_attempt").notNull(),
  naturalExpression: text("natural_expression").notNull(),
  furigana: text("furigana"),
  meaning: text("meaning").notNull(),
  usageNote: text("usage_note").notNull(),
  errorTag: text("error_tag").notNull(),
  // 100% Japanese cloze context (generated once and persisted)
  clozeSentence: text("cloze_sentence"),
  clozeHintJa: text("cloze_hint_ja"),
  exampleSentence: text("example_sentence"),
  // FSRS v6 state
  due: timestamp("due", { withTimezone: true }).notNull().defaultNow(),
  stability: real("stability").notNull().default(0),
  difficulty: real("difficulty").notNull().default(0),
  scheduledDays: integer("scheduled_days").notNull().default(0),
  learningSteps: integer("learning_steps").notNull().default(0),
  reps: integer("reps").notNull().default(0),
  lapses: integer("lapses").notNull().default(0),
  state: integer("state").notNull().default(0),
  lastReview: timestamp("last_review", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const srsReviews = pgTable("srs_reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  cardId: uuid("card_id")
    .notNull()
    .references(() => srsCards.id, { onDelete: "cascade" }),
  exercisePrompt: text("exercise_prompt").notNull(),
  userResponse: text("user_response").notNull(),
  rating: integer("rating").notNull(), // 1=Again, 2=Hard, 3=Good, 4=Easy
  passed: boolean("passed").notNull(),
  aiFeedback: text("ai_feedback").notNull(),
  betterVersion: text("better_version"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export interface RoleplayMessage {
  role: "partner" | "user";
  text: string;
  furigana?: string;
  coaching?: {
    isNatural: boolean;
    naturalAlternative: string;
    naturalAlternativeFurigana?: string;
    quickTip: string;
  };
  createdAt: string;
}

export interface RoleplayReviewSummary {
  overallFeedback: string;
  registerScore: string;
  turnHighlights: Array<{
    userLine: string;
    nativeLine: string;
    nativeLineFurigana?: string;
    note: string;
  }>;
  errorTags: string[];
  extractedGaps: ExtractedGap[];
}

export const roleplaySessions = pgTable("roleplay_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  scenarioId: text("scenario_id"),
  language: text("language").$type<Language>().notNull(),
  register: text("register").notNull(),
  title: text("title").notNull(),
  partnerRole: text("partner_role").notNull(),
  setting: text("setting").notNull(),
  userGoal: text("user_goal").notNull(),
  messages: jsonb("messages").$type<RoleplayMessage[]>().notNull().default([]),
  review: jsonb("review").$type<RoleplayReviewSummary | null>(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const notes = pgTable("notes", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  quote: text("quote").notNull(),
  body: text("body").notNull().default(""),
  sourcePath: text("source_path"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const apiUsageLogs = pgTable("api_usage_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  operation: text("operation").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  cachedTokens: integer("cached_tokens").notNull().default(0),
  totalTokens: integer("total_tokens").notNull().default(0),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Better Auth standard tables (PostgreSQL / Drizzle adapter)
export const authUser = pgTable("auth_user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const authSession = pgTable("auth_session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => authUser.id, { onDelete: "cascade" }),
});

export const authAccount = pgTable("auth_account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => authUser.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", {
    withTimezone: true,
  }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
    withTimezone: true,
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const authVerification = pgTable("auth_verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export type UserRow = typeof users.$inferSelect;
export type XpEventRow = typeof xpEvents.$inferSelect;
export type WritingEntryRow = typeof writingEntries.$inferSelect;
export type SrsCardRow = typeof srsCards.$inferSelect;
export type SrsReviewRow = typeof srsReviews.$inferSelect;
export type RoleplaySessionRow = typeof roleplaySessions.$inferSelect;
export type NoteRow = typeof notes.$inferSelect;
export type ApiUsageLogRow = typeof apiUsageLogs.$inferSelect;
