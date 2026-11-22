export interface FluencyPrompt {
  id: string;
  title: string;
  prompt: string;
  register: "tameguchi" | "teineigo" | "keigo";
  hints: string[];
}

export const FLUENCY_PROMPTS: FluencyPrompt[] = [
  {
    id: "fluency-hobby",
    title: "最近ハマっていること",
    prompt: "最近ハマっているアニメ・本・ゲーム・趣味について、何が面白いのか話してみよう。",
    register: "teineigo",
    hints: ["きっかけ", "一番好きなところ", "おすすめしたい人"],
  },
  {
    id: "fluency-weekend",
    title: "理想の週末の過ごし方",
    prompt: "何も予定がない週末があったら、朝起きてから夜までどう過ごしたいか話してみよう。",
    register: "tameguchi",
    hints: ["朝の過ごし方", "食べたいもの", "リラックス方法"],
  },
  {
    id: "fluency-japan-trip",
    title: "日本で行ってみたい場所",
    prompt: "日本で行ってみたい街や観光地を1つ選んで、そこで何をしたいか話してみよう。",
    register: "teineigo",
    hints: ["場所の名前", "食べてみたい名物", "季節や景色"],
  },
  {
    id: "fluency-work-tip",
    title: "仕事や勉強で工夫していること",
    prompt: "集中力を保つため、または効率よく進めるために普段意識していることを話してみよう。",
    register: "teineigo",
    hints: ["使っているツール", "習慣", "効果があったこと"],
  },
  {
    id: "fluency-food",
    title: "忘れられない美味しいお店・料理",
    prompt: "最近食べて感動した料理や、お気に入りのお店について紹介してみよう。",
    register: "tameguchi",
    hints: ["どんな味だったか", "お店の雰囲気", "また行きたい理由"],
  },
  {
    id: "fluency-morning-night",
    title: "朝型？夜型？その理由",
    prompt: "自分は朝型か夜型か、どの時間帯が一番調子がいいか話してみよう。",
    register: "teineigo",
    hints: ["普段の生活リズム", "良い点", "困ること"],
  },
];

const JA_FILLER_REGEX =
  /(えー+と|えっと|あのー+|うー+ん|そのー+|なんか(?=[、。\s])|まあ(?=[、。\s]))/g;

export function countJapaneseFillers(text: string): {
  count: number;
  matches: string[];
} {
  const matches = text.match(JA_FILLER_REGEX) ?? [];
  return { count: matches.length, matches };
}

export function calcCharsPerMinute(text: string, durationSec: number): number {
  const chars = text.replace(/[\s、。！？,.!?]/g, "").length;
  if (chars === 0 || durationSec <= 0) return 0;
  return Math.round((chars / durationSec) * 60);
}
