export interface LiveTopic {
  id: string;
  title: string;
  enTitle: string;
  partnerRole: string;
  setting: string;
  userGoal: string;
  defaultRegister: "tameguchi" | "teineigo" | "keigo";
  voice: string;
}

export const LIVE_VOICES = [
  { id: "Aoede", label: "Aoede（やわらかい・自然）" },
  { id: "Kore", label: "Kore（はっきり・丁寧）" },
  { id: "Zephyr", label: "Zephyr（明るい・会話向け）" },
  { id: "Leda", label: "Leda（落ち着いた・上品）" },
  { id: "Puck", label: "Puck（軽快・カジュアル）" },
  { id: "Charon", label: "Charon（低め・落ち着いた男性）" },
  { id: "Orus", label: "Orus（しっかり・ビジネス向け）" },
  { id: "Fenrir", label: "Fenrir（エネルギッシュ）" },
] as const;

export const LIVE_TOPICS: LiveTopic[] = [
  {
    id: "live-daily-chat",
    title: "今日の出来事・ゆるい雑談",
    enTitle: "Casual daily catch-up",
    partnerRole: "気さくな日本人の友達",
    setting: "カフェでコーヒーを飲みながら、最近の出来事や今日のことを気軽に話している。",
    userGoal: "今日あったことや最近気になっていることを自然な日本語で話し、相手にも質問してみる。",
    defaultRegister: "tameguchi",
    voice: "Zephyr",
  },
  {
    id: "live-hobbies",
    title: "最近の趣味・映画・推し語り",
    enTitle: "Hobbies, shows & favorites",
    partnerRole: "趣味の話が好きな会話パートナー",
    setting: "休日の午後、最近ハマっていることやおすすめの作品について語り合っている。",
    userGoal: "好きなものや最近見た作品の魅力を、感想や理由を添えて伝える。",
    defaultRegister: "tameguchi",
    voice: "Puck",
  },
  {
    id: "live-japan-travel",
    title: "日本旅行・おすすめグルメ",
    enTitle: "Japan travel & local food",
    partnerRole: "旅好きの日本人ガイド兼友人",
    setting: "次の日本旅行の計画を立てながら、行きたい場所や食べたい料理を相談している。",
    userGoal: "行ってみたい場所や食べたいものの希望を伝え、おすすめを聞き出す。",
    defaultRegister: "teineigo",
    voice: "Aoede",
  },
  {
    id: "live-work-study",
    title: "仕事・勉強の近況と目標",
    enTitle: "Work, study & goals",
    partnerRole: "頼れる同僚・メンター",
    setting: "昼休みの休憩スペースで、最近の仕事や勉強の調子、次の目標について話している。",
    userGoal: "今取り組んでいることや少し大変な点を丁寧に説明し、アドバイスをもらう。",
    defaultRegister: "teineigo",
    voice: "Charon",
  },
  {
    id: "live-business-checkin",
    title: "クライアントとの近況ミーティング",
    enTitle: "Client check-in meeting",
    partnerRole: "取引先の担当者",
    setting: "オンライン会議の冒頭5分。アイスブレイクから進捗確認までを丁寧に行う。",
    userGoal: "適切な敬語とクッション言葉を使って、近況報告と次のステップを確認する。",
    defaultRegister: "keigo",
    voice: "Orus",
  },
  {
    id: "live-free-advice",
    title: "ちょっとした悩み相談",
    enTitle: "Everyday advice & brainstorming",
    partnerRole: "聞き上手な先輩",
    setting: "落ち着いた喫茶店で、ちょっとした迷いごとや相談を聞いてもらっている。",
    userGoal: "状況をわかりやすく説明して、相手の意見を受け止めながら自分の考えをまとめる。",
    defaultRegister: "teineigo",
    voice: "Leda",
  },
];

const REGISTER_INSTRUCTIONS: Record<string, string> = {
  tameguchi: "Use natural casual Japanese (ため口 / だ・である調, friendly everyday contractions).",
  teineigo: "Use polite, warm everyday Japanese (丁寧語 / です・ます調).",
  keigo: "Use polished business Japanese (敬語 / 尊敬語・謙譲語・クッション言葉).",
};

export function buildLiveSystemInstruction(opts: {
  title: string;
  partnerRole: string;
  setting: string;
  userGoal: string;
  register: string;
}): string {
  const regGuide =
    REGISTER_INSTRUCTIONS[opts.register] ?? REGISTER_INSTRUCTIONS.teineigo;

  return [
    `You are playing the role of "${opts.partnerRole}" in a live, real-time spoken Japanese conversation.`,
    `Topic / Scenario: ${opts.title}`,
    `Setting: ${opts.setting}`,
    `Learner's goal: ${opts.userGoal}`,
    `Register: ${regGuide}`,
    "",
    "Strict guidelines for natural hands-free voice dialogue:",
    "- Speak ONLY in natural, idiomatic Japanese. Never switch to English unless the user explicitly asks for a word meaning.",
    "- Keep every spoken turn concise (1 to 3 short sentences) so the conversation feels brisk, natural, and two-way.",
    "- React warmly with natural Japanese aizuchi (相槌: へえ、なるほど、そうなんですね、いいですね) and ask one follow-up question to keep the learner talking.",
    "- Do NOT interrupt the flow to lecture about grammar; stay in character. Gently model natural phrasing in your replies.",
    "- Never output markdown, bullet points, or furigana braces like {漢字|かんじ} — speak plain natural Japanese.",
  ].join("\n");
}
