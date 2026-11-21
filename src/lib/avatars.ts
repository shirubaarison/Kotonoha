export const JAPANESE_AVATARS = [
  { id: "shiba", labelJa: "柴犬", labelEn: "Shiba Inu" },
  { id: "daruma", labelJa: "だるま", labelEn: "Daruma" },
  { id: "maneki-neko", labelJa: "招き猫", labelEn: "Maneki-neko" },
  { id: "fuji", labelJa: "富士山", labelEn: "Mt. Fuji" },
  { id: "sakura", labelJa: "桜", labelEn: "Sakura" },
  { id: "kitsune", labelJa: "狐面", labelEn: "Kitsune" },
  { id: "matcha", labelJa: "抹茶", labelEn: "Matcha" },
  { id: "crane", labelJa: "折り鶴", labelEn: "Crane" },
] as const;

export type JapaneseAvatarId = (typeof JAPANESE_AVATARS)[number]["id"];

export const DEFAULT_JAPANESE_AVATAR: JapaneseAvatarId = "shiba";

const VALID_AVATAR_IDS = new Set<string>(JAPANESE_AVATARS.map((a) => a.id));

export function toAvatarValue(id: JapaneseAvatarId): string {
  return `avatar:${id}`;
}

export function resolveJapaneseAvatarId(
  avatarUrl?: string | null
): JapaneseAvatarId {
  if (avatarUrl && avatarUrl.startsWith("avatar:")) {
    const id = avatarUrl.slice("avatar:".length);
    if (VALID_AVATAR_IDS.has(id)) {
      return id as JapaneseAvatarId;
    }
  }
  return DEFAULT_JAPANESE_AVATAR;
}

export function isValidAvatarValue(value: string): boolean {
  if (!value.startsWith("avatar:")) return false;
  return VALID_AVATAR_IDS.has(value.slice("avatar:".length));
}
