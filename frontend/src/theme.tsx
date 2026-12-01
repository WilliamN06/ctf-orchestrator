import type { ReactNode } from "react";

export const T = {
  bg: "#05070a",
  surface: "#0b0f14",
  border: "#161c24",
  border2: "#1f2933",
  accent: "#00ffe0",
  accent2: "#ff3c6e",
  gold: "#ffd166",
  green: "#22c55e",
  text: "#c8d6e5",
  muted: "#4a5568",
};

export const CAT: Record<string, { color: string; bg: string }> = {
  pwn: { color: "#ff3c6e", bg: "rgba(255,60,110,.12)" },
  crypto: { color: "#00ffe0", bg: "rgba(0,255,224,.10)" },
  forensics: { color: "#a78bfa", bg: "rgba(167,139,250,.12)" },
  web: { color: "#ffd166", bg: "rgba(255,209,102,.10)" },
  misc: { color: "#60a5fa", bg: "rgba(96,165,250,.12)" },
  rev: { color: "#fb923c", bg: "rgba(251,146,60,.12)" },
};

export const DIFF: Record<string, string> = {
  easy: "#22c55e",
  medium: "#ffd166",
  hard: "#ff3c6e",
  insane: "#a78bfa",
};

export const mono = "'Share Tech Mono', monospace";

export function Tag({ c, bg, children }: { c: string; bg: string; children: ReactNode }) {
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 9,
        fontFamily: mono,
        letterSpacing: 1,
        padding: "2px 8px",
        borderRadius: 3,
        color: c,
        background: bg,
        border: `1px solid ${c}33`,
      }}
    >
      {children}
    </span>
  );
}

export const overlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,.82)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backdropFilter: "blur(4px)",
  padding: 16,
} as const;
