import { useEffect, useRef, useState } from "react";
import { ApiError, getChallenge, getHintChat, sendHintChat } from "../lib/api";
import type { ChallengeSummary, HintAction, UnlockedHint } from "../lib/types";
import { T, mono, overlay } from "../theme";

interface Line {
  role: "user" | "assistant";
  text: string;
  action?: HintAction | null;
}

const ACTION_LABEL: Record<HintAction, string> = {
  ask_question: "QUESTION",
  explain_concept: "EXPLAINER",
  offer_hint: "HINT",
  refuse: "DECLINED",
};

export default function HintChat({
  challenge,
  token,
  onClose,
}: {
  challenge: ChallengeSummary;
  token: string;
  onClose: () => void;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [hints, setHints] = useState<UnlockedHint[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([getChallenge(challenge.slug, token), getHintChat(challenge.slug, token)])
      .then(([detail, history]) => {
        setHints(detail.unlocked_hints);
        setLines(history.map((h) => ({ role: h.role, text: h.content, action: h.action })));
      })
      .catch((e) => setStatus((e as Error).message));
  }, [challenge.slug, token]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines, hints]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setLines((l) => [...l, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const r = await sendHintChat(challenge.slug, text, token);
      setLines((l) => [...l, { role: "assistant", text: r.message, action: r.action }]);
      if (r.unlocked_hint) setHints((h) => [...h, r.unlocked_hint!]);
      setStatus(r.hint_status);
    } catch (e) {
      const unavailable = e instanceof ApiError && e.status === 503;
      setLines((l) => l.slice(0, -1));
      setInput(text);
      setStatus(unavailable ? "The hint assistant is offline right now." : (e as Error).message);
    }
    setLoading(false);
  };

  return (
    <div style={{ ...overlay, zIndex: 300 }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        style={{
          width: 540,
          maxWidth: "100%",
          maxHeight: "88vh",
          background: T.surface,
          border: `1px solid ${T.border2}`,
          borderRadius: 8,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "13px 18px",
            borderBottom: `1px solid ${T.border2}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div>
            <div style={{ fontFamily: mono, fontSize: 10, color: T.accent, letterSpacing: 2, marginBottom: 3 }}>
              ⬡ HINT ASSISTANT
            </div>
            <div style={{ fontWeight: 700, fontSize: 14, color: T.text }}>{challenge.name}</div>
            <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, marginTop: 2 }}>
              {hints.length}/{challenge.hint_count} hints unlocked
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: `1px solid ${T.border2}`,
              color: T.muted,
              borderRadius: 4,
              padding: "4px 12px",
              fontFamily: mono,
              fontSize: 10,
            }}
          >
            CLOSE
          </button>
        </div>

        {hints.length > 0 && (
          <div style={{ padding: "10px 18px 0", display: "flex", flexDirection: "column", gap: 6 }}>
            {hints.map((h) => (
              <div
                key={h.position}
                style={{
                  padding: "8px 12px",
                  borderRadius: 4,
                  background: "rgba(255,209,102,.06)",
                  border: "1px solid rgba(255,209,102,.25)",
                  fontSize: 12,
                  color: T.text,
                  lineHeight: 1.5,
                }}
              >
                <span style={{ fontFamily: mono, fontSize: 9, color: T.gold, marginRight: 8 }}>
                  HINT {h.position}
                </span>
                {h.text}
              </div>
            ))}
          </div>
        )}

        <div style={{ flex: 1, overflowY: "auto", padding: "14px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          {lines.length === 0 && (
            <div style={{ fontFamily: mono, fontSize: 11, color: T.muted }}>
              Tell the assistant what you've tried and where you're stuck.
            </div>
          )}
          {lines.map((m, i) => (
            <div
              key={i}
              style={{
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "88%",
                background: m.role === "user" ? "rgba(0,255,224,.07)" : "rgba(255,255,255,.03)",
                border: `1px solid ${m.role === "user" ? "rgba(0,255,224,.2)" : T.border2}`,
                borderRadius: m.role === "user" ? "8px 8px 2px 8px" : "2px 8px 8px 8px",
                padding: "10px 14px",
              }}
            >
              <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, marginBottom: 5, letterSpacing: 1 }}>
                {m.role === "user" ? "YOU" : `ASSISTANT${m.action ? ` · ${ACTION_LABEL[m.action]}` : ""}`}
              </div>
              {/* plain text on purpose: model output is never rendered as HTML */}
              <div style={{ fontSize: 13, color: T.text, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{m.text}</div>
            </div>
          ))}
          {loading && <div style={{ fontFamily: mono, fontSize: 11, color: T.muted }}>thinking...</div>}
          <div ref={bottom} />
        </div>

        {status && (
          <div style={{ padding: "0 18px 8px", fontFamily: mono, fontSize: 10, color: T.muted }}>{status}</div>
        )}

        <div style={{ padding: "12px 18px", borderTop: `1px solid ${T.border2}`, display: "flex", gap: 8 }}>
          <input
            autoFocus
            value={input}
            maxLength={1000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="What are you stuck on?"
            style={{
              flex: 1,
              padding: "9px 14px",
              fontSize: 12,
              borderRadius: 4,
              background: T.bg,
              border: `1px solid ${T.border2}`,
              color: T.text,
              fontFamily: mono,
            }}
          />
          <button
            onClick={send}
            disabled={loading || !input.trim()}
            style={{
              background: loading || !input.trim() ? T.border2 : T.accent,
              color: "#000",
              border: "none",
              borderRadius: 4,
              padding: "9px 18px",
              fontFamily: mono,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 1,
            }}
          >
            SEND
          </button>
        </div>
      </div>
    </div>
  );
}
