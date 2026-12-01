import { useState } from "react";
import { registerTeam } from "../lib/api";
import type { Team } from "../lib/types";
import { T, mono, overlay } from "../theme";

const COUNTRIES = ["🇬🇧", "🇺🇸", "🇩🇪", "🇫🇷", "🇯🇵", "🇧🇷", "🇨🇦", "🇦🇺", "🇳🇱", "🇸🇬", "🏳"];

export default function RegisterModal({
  onRegister,
  onClose,
}: {
  onRegister: (team: Team) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [country, setCountry] = useState("🇬🇧");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const created = await registerTeam(name.trim(), country);
      onRegister({ id: created.id, name: created.name, token: created.token, country });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{ ...overlay, background: "rgba(0,0,0,.9)", zIndex: 500 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          width: 380,
          maxWidth: "100%",
          background: T.surface,
          border: `1px solid ${T.border2}`,
          borderRadius: 8,
          padding: 32,
        }}
      >
        <div style={{ fontFamily: mono, fontSize: 10, color: T.accent, letterSpacing: 3, marginBottom: 6 }}>
          ⬡ CTF//ORCH
        </div>
        <div style={{ fontWeight: 700, fontSize: 20, color: T.text, marginBottom: 24 }}>
          Register your team
        </div>

        <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, letterSpacing: 2, marginBottom: 6 }}>
          TEAM NAME
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="e.g. 0xDEADBEEF"
          style={{
            width: "100%",
            padding: "10px 14px",
            fontSize: 13,
            marginBottom: 14,
            background: "#080c10",
            border: `1px solid ${T.border2}`,
            borderRadius: 4,
            color: T.text,
            fontFamily: mono,
            outline: "none",
          }}
        />

        <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, letterSpacing: 2, marginBottom: 6 }}>
          COUNTRY
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 22 }}>
          {COUNTRIES.map((c) => (
            <button
              key={c}
              onClick={() => setCountry(c)}
              style={{
                fontSize: 18,
                background: country === c ? "rgba(0,255,224,.1)" : "none",
                border: `1px solid ${country === c ? "rgba(0,255,224,.3)" : T.border2}`,
                borderRadius: 4,
                padding: "4px 8px",
                cursor: "pointer",
              }}
            >
              {c}
            </button>
          ))}
        </div>

        {error && (
          <div
            style={{
              marginBottom: 14,
              padding: "8px 12px",
              borderRadius: 4,
              background: "rgba(255,60,110,.1)",
              fontFamily: mono,
              fontSize: 11,
              color: T.accent2,
            }}
          >
            {error}
          </div>
        )}

        <button
          onClick={submit}
          disabled={loading || !name.trim()}
          style={{
            width: "100%",
            padding: 12,
            background: loading ? T.border2 : T.accent,
            color: "#000",
            border: "none",
            borderRadius: 4,
            fontFamily: mono,
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 2,
          }}
        >
          {loading ? "REGISTERING..." : "JOIN COMPETITION →"}
        </button>
      </div>
    </div>
  );
}
