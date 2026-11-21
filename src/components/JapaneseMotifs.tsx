import React from "react";

/**
 * Minimalist Vermilion Torii Gate framed by a Rising Sun disc.
 */
export function ToriiSunLogo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Rising Sun (日の丸) */}
      <circle cx="32" cy="28" r="20" fill="var(--sun)" opacity="0.22" />
      <circle cx="32" cy="28" r="13" fill="var(--sun)" opacity="0.88" />

      {/* Torii Gate (鳥居) */}
      {/* Top curved lintel (Kasagi) */}
      <path
        d="M8 21C17 24.5 47 24.5 56 21L54.5 26C46 28.5 18 28.5 9.5 26L8 21Z"
        fill="var(--brand)"
      />
      {/* Lower crossbeam (Nuki) */}
      <rect x="13" y="31" width="38" height="4" rx="1.5" fill="var(--brand)" />
      {/* Center tablet (Gakuzuka) */}
      <rect x="29.5" y="25.5" width="5" height="6.5" rx="0.8" fill="var(--brand)" />
      {/* Left & Right pillars (Hashira) */}
      <path d="M19.5 27H24L22.5 54H17.5L19.5 27Z" fill="var(--brand)" />
      <path d="M40 27H44.5L46.5 54H41.5L40 27Z" fill="var(--brand)" />
      {/* Pillar bases (Nemaki) */}
      <rect x="16" y="51.5" width="8" height="3.5" rx="1" fill="var(--text)" opacity="0.7" />
      <rect x="40" y="51.5" width="8" height="3.5" rx="1" fill="var(--text)" opacity="0.7" />
    </svg>
  );
}

/**
 * Serene Shrine & Rising Sun header banner with subtle Mount Fuji & Torii silhouette.
 */
export function ShrineHeroBanner({
  jpTitle,
  enSubtitle,
}: {
  jpTitle: string;
  enSubtitle: string;
}) {
  return (
    <div className="washi-card relative overflow-hidden rounded-2xl px-5 py-4 sm:px-6 sm:py-5">
      {/* Decorative Rising Sun + Fuji + Torii Silhouette on the right */}
      <svg
        viewBox="0 0 320 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute -right-6 bottom-0 h-full w-48 opacity-25 sm:-right-4 sm:w-72 sm:opacity-90"
        aria-hidden="true"
      >
        {/* Rising sun glow */}
        <circle cx="215" cy="54" r="44" fill="var(--sun)" opacity="0.14" />
        <circle cx="215" cy="54" r="28" fill="var(--sun)" opacity="0.28" />

        {/* Distant Mount Fuji silhouette */}
        <path
          d="M70 120L148 48C154 43 164 43 170 48L248 120H70Z"
          fill="var(--indigo)"
          opacity="0.14"
        />
        {/* Snow cap */}
        <path
          d="M148 48C154 43 164 43 170 48L182 59L171 55L163 62L155 55L143 60L148 48Z"
          fill="var(--surface)"
          opacity="0.8"
        />

        {/* Subtle drifting mist clouds */}
        <path
          d="M40 94H130M185 88H295"
          stroke="var(--gold)"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.38"
        />

        {/* Foreground Torii Gate silhouette */}
        <g transform="translate(222, 46)">
          <path
            d="M0 4C12 8.5 48 8.5 60 4L58 10C47 13 13 13 2 10L0 4Z"
            fill="var(--brand)"
            opacity="0.9"
          />
          <rect x="6" y="16" width="48" height="4.5" rx="1.5" fill="var(--brand)" opacity="0.9" />
          <rect x="27" y="10" width="6" height="7" fill="var(--brand)" opacity="0.9" />
          <path d="M13 11H18.5L16.5 74H11L13 11Z" fill="var(--brand)" opacity="0.9" />
          <path d="M41.5 11H47L49 74H43.5L41.5 11Z" fill="var(--brand)" opacity="0.9" />
        </g>
      </svg>

      <div className="relative z-10 max-w-xl">
        <h1 className="font-jp-serif text-xl font-bold tracking-wide sm:text-2xl">
          {jpTitle}
        </h1>
        <p className="mt-1 text-xs leading-relaxed sm:text-sm" style={{ color: "var(--text-muted)" }}>
          {enSubtitle}
        </p>
      </div>
    </div>
  );
}

export function HankoStamp({
  char,
  size = "sm",
  title,
}: {
  char: string;
  size?: "sm" | "md";
  title?: string;
}) {
  const dim = size === "md" ? "h-7 w-7 text-sm" : "h-5 w-5 text-[11px]";
  return (
    <span className={`hanko-seal ${dim}`} title={title} aria-label={title}>
      {char}
    </span>
  );
}
