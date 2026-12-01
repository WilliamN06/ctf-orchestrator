import { useState } from "react";
import { ApiError } from "../lib/api";
import type { ChallengeSummary, FlagResult } from "../lib/types";
import { CAT, T, Tag, mono, overlay } from "../theme";

type Outcome = FlagResult | { error: string };

function label(r: Outcome): string {
  if ("error" in r) return r.error;
  if (!r.correct) return "✗ INCORRECT FLAG";
  if (r.already_solved) return "ALREADY SOLVED";
  return r.first_blood ? "🩸 FIRST BLOOD! CORRECT FLAG" : "✓ CORRECT FLAG, SOLVED";
}

export default function FlagModal({
  challenge,
  onClose,
  onSubmit,
}: {
  challenge: ChallengeSummary;
  onClose: () => void;
  onSubmit: (slug: string, flag: string) => Promise<FlagResult>;
}) {
  const [flag, setFlag] = useState("");
  const [result, setResult] = useState<Outcome | null>(null);
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);
  const correct = result && !("error" in result) && result.correct;
  const cat = CAT[challenge.category];

  const submit = async () => {
    if (!flag.trim() || loading) return;
    setLoading(true);
    try {
      const r = await onSubmit(challenge.slug, flag.trim());
      setResult(r);
      if (!r.correct) {
        setShake(true);
        setTimeout(() => setShake(false), 500);
      } else setTimeout(onClose, 1400);
    } catch (e) {
      const msg =
        e instanceof ApiError && e.status === 429
          ? `Too many attempts. Try again in ${e.retryAfter ?? 60}s.`
          : (e as Error).message;
      setResult({ error: msg });
    }
    setLoading(false);
  };

  return (
    <div style={{ ...overlay, zIndex: 200 }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <style>{`@keyframes sh{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}`}</style>
      <div
        style={{
          width: 420,
          maxWidth: "100%",
          background: T.surface,
          border: `1px solid ${T.border2}`,
          borderRadius: 8,
          padding: 24,
          animation: shake ? "sh .4s ease" : "none",
          boxShadow: correct ? "0 0 60px rgba(34,197,94,.25)" : "0 30px 60px rgba(0,0,0,.5)",
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 14 }}>
          {cat && (
            <Tag c={cat.color} bg={cat.bg}>
              {challenge.category.toUpperCase()}
            </Tag>
          )}
          <span style={{ fontWeight: 700, fontSize: 15, color: T.text }}>{challenge.name}</span>
        </div>
        <div style={{ fontFamily: mono, fontSize: 20, color: T.accent, marginBottom: 18 }}>
          {challenge.points} pts
        </div>
        <input
          autoFocus
          value={flag}
          onChange={(e) => {
            setFlag(e.target.value);
            setResult(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="CTF{...}"
          style={{
            width: "100%",
            padding: "10px 14px",
            fontSize: 13,
            borderRadius: 4,
            marginBottom: 12,
            background: T.bg,
            border: `1px solid ${correct ? T.green : result ? T.accent2 : T.border2}`,
            color: T.text,
            fontFamily: mono,
            outline: "none",
          }}
        />
        {result && (
          <div
            style={{
              marginBottom: 12,
              padding: "8px 12px",
              borderRadius: 4,
              fontFamily: mono,
              fontSize: 12,
              letterSpacing: 1,
              background: correct ? "rgba(34,197,94,.12)" : "rgba(255,60,110,.12)",
              color: correct ? T.green : T.accent2,
            }}
          >
            {label(result)}
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={submit}
            disabled={loading || !flag.trim()}
            style={{
              flex: 1,
              background: T.accent,
              color: "#000",
              border: "none",
              borderRadius: 4,
              padding: 10,
              fontFamily: mono,
              fontSize: 12,
              letterSpacing: 1,
              fontWeight: 700,
            }}
          >
            SUBMIT FLAG
          </button>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: `1px solid ${T.border2}`,
              color: T.muted,
              borderRadius: 4,
              padding: "10px 16px",
              fontFamily: mono,
              fontSize: 12,
            }}
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
}
