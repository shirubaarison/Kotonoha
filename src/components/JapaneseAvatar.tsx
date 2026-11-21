"use client";

import {
  resolveJapaneseAvatarId,
  type JapaneseAvatarId,
} from "@/lib/avatars";

interface JapaneseAvatarProps {
  avatar?: string | null;
  avatarId?: JapaneseAvatarId;
  className?: string;
}

export function JapaneseAvatar({
  avatar,
  avatarId,
  className = "h-10 w-10",
}: JapaneseAvatarProps) {
  const id = avatarId ?? resolveJapaneseAvatarId(avatar);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] shadow-2xs ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full">
        {id === "shiba" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#f6ebd6" />
            {/* Ears */}
            <path d="M14 28 L19 11 L29 22 Z" fill="#d98c45" />
            <path d="M17 25 L20 15 L26 22 Z" fill="#f7dec2" />
            <path d="M50 28 L45 11 L35 22 Z" fill="#d98c45" />
            <path d="M47 25 L44 15 L38 22 Z" fill="#f7dec2" />
            {/* Face */}
            <ellipse cx="32" cy="35" rx="19" ry="16" fill="#d98c45" />
            <path
              d="M15 37 C17 29, 25 32, 32 33 C39 32, 47 29, 49 37 C47 47, 40 51, 32 51 C24 51, 17 47, 15 37 Z"
              fill="#fff9ef"
            />
            {/* Eyebrows */}
            <circle cx="24" cy="28" r="2" fill="#fff9ef" />
            <circle cx="40" cy="28" r="2" fill="#fff9ef" />
            {/* Eyes & nose */}
            <circle cx="24.5" cy="34.5" r="2.2" fill="#221d17" />
            <circle cx="39.5" cy="34.5" r="2.2" fill="#221d17" />
            <ellipse cx="32" cy="39" rx="3" ry="2.2" fill="#221d17" />
            <path
              d="M28.5 43 Q32 46 35.5 43"
              fill="none"
              stroke="#221d17"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Red bandana */}
            <path d="M18 48 Q32 55 46 48 L43 57 Q32 61 21 57 Z" fill="#c6362c" />
          </>
        )}

        {id === "daruma" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#faeae6" />
            {/* Body */}
            <ellipse cx="32" cy="35" rx="22" ry="23" fill="#c6362c" />
            {/* Face opening */}
            <ellipse cx="32" cy="29" rx="15" ry="11" fill="#fff8eb" />
            {/* Bold eyebrows */}
            <path
              d="M20 25 Q25 21 29 25"
              fill="none"
              stroke="#221d17"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M35 25 Q39 21 44 25"
              fill="none"
              stroke="#221d17"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Eyes */}
            <circle cx="25" cy="30" r="3.2" fill="#221d17" />
            <circle cx="24" cy="29" r="1" fill="#fff" />
            <circle cx="39" cy="30" r="3.2" fill="#221d17" />
            <circle cx="38" cy="29" r="1" fill="#fff" />
            {/* Mustache */}
            <path
              d="M23 36 Q32 33 41 36"
              fill="none"
              stroke="#221d17"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Gold belly accents */}
            <path
              d="M20 47 Q32 52 44 47"
              fill="none"
              stroke="#d9a648"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="32" cy="44" r="2.2" fill="#d9a648" />
          </>
        )}

        {id === "maneki-neko" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#f7eedc" />
            {/* Ears */}
            <path d="M16 26 L18 11 L29 20 Z" fill="#fffdf8" stroke="#d9ccb4" strokeWidth="1.2" />
            <path d="M18.5 23 L19.5 14.5 L26 20 Z" fill="#e88d86" />
            <path d="M48 26 L46 11 L35 20 Z" fill="#fffdf8" stroke="#d9ccb4" strokeWidth="1.2" />
            <path d="M45.5 23 L44.5 14.5 L38 20 Z" fill="#e88d86" />
            {/* Head */}
            <ellipse cx="32" cy="34" rx="19" ry="17" fill="#fffdf8" stroke="#d9ccb4" strokeWidth="1.2" />
            {/* Calico spot */}
            <path d="M15 26 C18 20, 26 21, 25 27 C21 29, 17 29, 15 26 Z" fill="#d98c45" />
            {/* Happy eyes */}
            <path d="M22 33 Q25 30 28 33" fill="none" stroke="#221d17" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M36 33 Q39 30 42 33" fill="none" stroke="#221d17" strokeWidth="2.2" strokeLinecap="round" />
            {/* Nose & mouth */}
            <polygon points="32,37 30,35 34,35" fill="#e88d86" />
            <path d="M29 39 Q32 41.5 35 39" fill="none" stroke="#221d17" strokeWidth="1.6" strokeLinecap="round" />
            {/* Red collar & gold bell */}
            <path d="M17 48 Q32 54 47 48" fill="none" stroke="#c6362c" strokeWidth="5" strokeLinecap="round" />
            <circle cx="32" cy="52" r="4.5" fill="#d9a648" stroke="#9e7426" strokeWidth="1" />
          </>
        )}

        {id === "fuji" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#f7eed9" />
            {/* Rising Sun */}
            <circle cx="44" cy="20" r="9" fill="#c6362c" />
            {/* Mountain */}
            <path d="M4 54 L26 22 Q32 19 38 22 L60 54 Z" fill="#2f4f7f" />
            {/* Snow cap */}
            <path d="M26 22 Q32 19 38 22 L43 30 L38 28 L35 32 L32 28 L29 32 L26 28 L21 30 Z" fill="#fffdf8" />
            {/* Clouds */}
            <rect x="8" y="47" width="18" height="4" rx="2" fill="#fffdf8" opacity="0.85" />
            <rect x="38" y="51" width="16" height="4" rx="2" fill="#fffdf8" opacity="0.85" />
          </>
        )}

        {id === "sakura" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#fdf1f0" />
            {[0, 72, 144, 216, 288].map((deg) => (
              <path
                key={deg}
                d="M32 32 C26 22, 24 12, 30 10 L32 14 L34 10 C40 12, 38 22, 32 32 Z"
                fill="#f2a7b3"
                transform={`rotate(${deg} 32 32)`}
              />
            ))}
            <circle cx="32" cy="32" r="4.5" fill="#e4633f" />
            <circle cx="32" cy="32" r="2" fill="#f8d486" />
          </>
        )}

        {id === "kitsune" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#2f4f7f" />
            {/* Ears */}
            <path d="M16 28 L17 9 L29 21 Z" fill="#fffdf8" />
            <path d="M18.5 23 L19 13 L25.5 20 Z" fill="#c6362c" />
            <path d="M48 28 L47 9 L35 21 Z" fill="#fffdf8" />
            <path d="M45.5 23 L45 13 L38.5 20 Z" fill="#c6362c" />
            {/* Mask face */}
            <path d="M14 27 Q32 17 50 27 Q48 45 32 55 Q16 45 14 27 Z" fill="#fffdf8" />
            {/* Red shrine markings */}
            <path d="M32 22 L34.5 27 L32 31 L29.5 27 Z" fill="#c6362c" />
            <path d="M19 34 Q24 31 28 35" fill="none" stroke="#c6362c" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M45 34 Q40 31 36 35" fill="none" stroke="#c6362c" strokeWidth="2.4" strokeLinecap="round" />
            {/* Slanted fox eyes */}
            <path d="M21 37 Q25 36 28 38.5" fill="none" stroke="#221d17" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M43 37 Q39 36 36 38.5" fill="none" stroke="#221d17" strokeWidth="2.2" strokeLinecap="round" />
            {/* Nose */}
            <circle cx="32" cy="48" r="2.2" fill="#221d17" />
          </>
        )}

        {id === "matcha" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#eef4ea" />
            {/* Steam */}
            <path d="M25 22 Q23 17 26 13" fill="none" stroke="#9db59a" strokeWidth="2" strokeLinecap="round" />
            <path d="M33 20 Q31 15 34 11" fill="none" stroke="#9db59a" strokeWidth="2" strokeLinecap="round" />
            <path d="M41 22 Q39 17 42 13" fill="none" stroke="#9db59a" strokeWidth="2" strokeLinecap="round" />
            {/* Chawan Bowl */}
            <path d="M13 30 H51 C50 45, 43 52, 32 52 C21 52, 14 45, 13 30 Z" fill="#3a332b" />
            {/* Matcha tea top */}
            <ellipse cx="32" cy="30" rx="19" ry="5" fill="#5e9650" />
            <ellipse cx="32" cy="30" rx="14" ry="3" fill="#7cb86c" />
            {/* Base */}
            <rect x="24" y="51" width="16" height="4" rx="2" fill="#26211c" />
          </>
        )}

        {id === "crane" && (
          <>
            <circle cx="32" cy="32" r="32" fill="#f6efe0" />
            {/* Back wing */}
            <polygon points="32,33 12,17 24,38" fill="#44699c" />
            {/* Body */}
            <polygon points="22,38 32,27 44,38 32,45" fill="#2f4f7f" />
            {/* Front wing */}
            <polygon points="30,36 52,18 40,40" fill="#c6362c" />
            {/* Neck & head */}
            <polygon points="24,38 17,22 12,26 19,27 27,40" fill="#d9a648" />
            {/* Tail */}
            <polygon points="40,39 51,46 42,43" fill="#2f4f7f" />
          </>
        )}
      </svg>
    </span>
  );
}
