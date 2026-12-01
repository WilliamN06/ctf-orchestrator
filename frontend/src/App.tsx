import { useState } from "react";
import FlagModal from "./components/FlagModal";
import HintChat from "./components/HintChat";
import RegisterModal from "./components/RegisterModal";
import { useCompetition } from "./hooks/useCompetition";
import type { ChallengeSummary } from "./lib/types";
import { CAT, DIFF, T, Tag, mono } from "./theme";

function ChallengeCard({
  ch,
  solved,
  teamCount,
  idx,
  onFlag,
  onHint,
}: {
  ch: ChallengeSummary;
  solved: boolean;
  teamCount: number;
  idx: number;
  onFlag: () => void;
  onHint: () => void;
}) {
  const cat = CAT[ch.category] ?? CAT.misc;
  const pct = teamCount ? Math.round((ch.solves / teamCount) * 100) : 0;
  return (
    <div
      style={{
        background: solved ? "rgba(34,197,94,.04)" : T.surface,
        border: `1px solid ${solved ? "rgba(34,197,94,.25)" : T.border}`,
        borderRadius: 6,
        padding: 18,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        animation: "fadeUp .35s ease both",
        animationDelay: `${idx * 40}ms`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", gap: 6 }}>
          <Tag c={cat.color} bg={cat.bg}>
            {ch.category.toUpperCase()}
          </Tag>
          <Tag c={DIFF[ch.difficulty] ?? T.muted} bg={(DIFF[ch.difficulty] ?? T.muted) + "18"}>
            {ch.difficulty.toUpperCase()}
          </Tag>
        </div>
        {solved && <span style={{ fontFamily: mono, fontSize: 9, color: T.green, letterSpacing: 2 }}>✓ SOLVED</span>}
      </div>

      <div>
        <div style={{ fontWeight: 700, fontSize: 15, color: T.text, marginBottom: 5 }}>{ch.name}</div>
        <div style={{ fontFamily: mono, fontSize: 11, color: T.muted, lineHeight: 1.6 }}>{ch.description}</div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ fontFamily: mono, fontSize: 22, color: T.accent, fontWeight: 700 }}>
          {ch.points}
          <span style={{ fontSize: 11, color: T.muted, marginLeft: 4 }}>pts</span>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, marginBottom: 4 }}>
            {ch.solves} solves ({pct}%)
          </div>
          <div style={{ width: 70, height: 2, background: T.border }}>
            <div style={{ width: `${pct}%`, height: "100%", background: cat.color }} />
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        {solved ? (
          <div
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: mono,
              fontSize: 11,
              color: T.green,
              padding: 8,
              background: "rgba(34,197,94,.06)",
              borderRadius: 4,
            }}
          >
            ✓ COMPLETE
          </div>
        ) : (
          <button
            onClick={onFlag}
            style={{
              flex: 1,
              background: T.accent,
              color: "#000",
              border: "none",
              borderRadius: 4,
              padding: 8,
              fontFamily: mono,
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            SUBMIT FLAG
          </button>
        )}
        {!solved && ch.hint_count > 0 && (
          <button
            onClick={onHint}
            style={{
              background: "none",
              border: `1px solid ${T.border2}`,
              color: T.muted,
              borderRadius: 4,
              padding: "8px 14px",
              fontFamily: mono,
              fontSize: 11,
            }}
          >
            HINTS
          </button>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const { challenges, solved, scoreboard, feed, team, loading, connected, saveTeam, logout, submit } =
    useCompetition();
  const [view, setView] = useState<"challenges" | "scoreboard">("challenges");
  const [filter, setFilter] = useState("all");
  const [flagFor, setFlagFor] = useState<ChallengeSummary | null>(null);
  const [hintsFor, setHintsFor] = useState<ChallengeSummary | null>(null);
  const [showReg, setShowReg] = useState(false);

  const requireTeam = (then: () => void) => (team ? then() : setShowReg(true));
  const cats = ["all", ...Object.keys(CAT)];
  const filtered = challenges.filter((c) => filter === "all" || c.category === filter);
  const maxScore = scoreboard[0]?.score || 1;
  const you = scoreboard.find((t) => t.team_id === team?.id);

  if (loading)
    return (
      <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: mono, color: T.muted, fontSize: 12, letterSpacing: 3 }}>LOADING CHALLENGES...</div>
      </div>
    );

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.text }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Rajdhani:wght@400;600;700&display=swap');
        body { font-family: 'Rajdhani', sans-serif; }
        button { cursor: pointer; }
        ::-webkit-scrollbar { width: 3px; } ::-webkit-scrollbar-thumb { background: #1f2933; }
        @keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: .3 } }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: translateY(0) } }
        .layout { display: flex; }
        .feed { width: 250px; flex-shrink: 0; border-left: 1px solid ${T.border}; }
        @media (max-width: 800px) { .layout { flex-direction: column; } .feed { width: auto; border-left: none; } }
      `}</style>

      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 100,
          background: "rgba(5,7,10,.94)",
          backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${T.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          padding: "0 16px",
          minHeight: 52,
        }}
      >
        <span style={{ fontFamily: mono, fontSize: 13, color: T.accent, letterSpacing: 3 }}>⬡ CTF//ORCH</span>
        <div style={{ display: "flex" }}>
          {(["challenges", "scoreboard"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              style={{
                background: "none",
                border: "none",
                borderBottom: `2px solid ${view === v ? T.accent : "transparent"}`,
                color: view === v ? T.accent : T.muted,
                padding: "0 16px",
                height: 52,
                fontFamily: mono,
                fontSize: 11,
                letterSpacing: 2,
                textTransform: "uppercase",
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: connected ? T.green : T.accent2,
                animation: "pulse 2s infinite",
              }}
            />
            <span style={{ fontFamily: mono, fontSize: 9, color: connected ? T.green : T.accent2 }}>
              {connected ? "LIVE" : "OFFLINE"}
            </span>
          </span>
          {team ? (
            <>
              <span style={{ fontFamily: mono, fontSize: 11, color: T.accent }}>{team.name}</span>
              {you && <Tag c={T.muted} bg="transparent">#{you.rank}</Tag>}
              <button
                onClick={logout}
                style={{
                  background: "none",
                  border: `1px solid ${T.border2}`,
                  color: T.muted,
                  borderRadius: 3,
                  padding: "3px 10px",
                  fontFamily: mono,
                  fontSize: 9,
                }}
              >
                LOGOUT
              </button>
            </>
          ) : (
            <button
              onClick={() => setShowReg(true)}
              style={{
                background: T.accent,
                color: "#000",
                border: "none",
                borderRadius: 4,
                padding: "6px 14px",
                fontFamily: mono,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 1,
              }}
            >
              REGISTER
            </button>
          )}
        </div>
      </nav>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          background: T.surface,
          borderBottom: `1px solid ${T.border}`,
        }}
      >
        {[
          { label: "TEAMS", value: scoreboard.length, sub: "registered" },
          { label: "CHALLENGES", value: challenges.length, sub: `${solved.size} solved by you` },
          { label: "YOUR RANK", value: you ? `#${you.rank}` : "—", sub: `of ${scoreboard.length}` },
          { label: "YOUR SCORE", value: you?.score ?? 0, sub: "points" },
        ].map((s) => (
          <div key={s.label} style={{ padding: "12px 24px" }}>
            <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, letterSpacing: 2, marginBottom: 3 }}>{s.label}</div>
            <div style={{ fontFamily: mono, fontSize: 20, fontWeight: 700 }}>{s.value}</div>
            <div style={{ fontFamily: mono, fontSize: 9, color: T.muted, marginTop: 2 }}>{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="layout">
        <main style={{ flex: 1, minWidth: 0, padding: 16 }}>
          {view === "challenges" ? (
            <>
              <div style={{ display: "flex", gap: 6, marginBottom: 20, flexWrap: "wrap" }}>
                {cats.map((c) => (
                  <button
                    key={c}
                    onClick={() => setFilter(c)}
                    style={{
                      background: filter === c ? T.accent : "none",
                      color: filter === c ? "#000" : T.muted,
                      border: `1px solid ${filter === c ? T.accent : T.border2}`,
                      borderRadius: 3,
                      padding: "4px 12px",
                      fontFamily: mono,
                      fontSize: 10,
                      letterSpacing: 1,
                    }}
                  >
                    {c.toUpperCase()}
                  </button>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
                {filtered.map((ch, i) => (
                  <ChallengeCard
                    key={ch.slug}
                    ch={ch}
                    idx={i}
                    solved={solved.has(ch.slug)}
                    teamCount={scoreboard.length}
                    onFlag={() => requireTeam(() => setFlagFor(ch))}
                    onHint={() => requireTeam(() => setHintsFor(ch))}
                  />
                ))}
              </div>
            </>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {scoreboard.length === 0 && (
                <div style={{ fontFamily: mono, fontSize: 11, color: T.muted }}>No teams yet.</div>
              )}
              {scoreboard.map((t, i) => {
                const isYou = t.team_id === team?.id;
                return (
                  <div
                    key={t.team_id}
                    style={{
                      background: isYou ? "rgba(0,255,224,.04)" : T.surface,
                      border: `1px solid ${isYou ? "rgba(0,255,224,.2)" : T.border}`,
                      borderRadius: 4,
                      position: "relative",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        width: `${(t.score / maxScore) * 100}%`,
                        background: "rgba(255,255,255,.015)",
                        transition: "width .6s ease",
                      }}
                    />
                    <div
                      style={{
                        position: "relative",
                        padding: "11px 18px",
                        display: "grid",
                        gridTemplateColumns: "44px 1fr 80px 70px",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          fontFamily: mono,
                          fontSize: 16,
                          fontWeight: 700,
                          color: i < 3 ? ["#ffd700", "#c0c0c0", "#cd7f32"][i] : T.muted,
                        }}
                      >
                        #{t.rank}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                        <span>{t.country}</span>
                        <span style={{ fontWeight: 700, fontSize: 14, color: isYou ? T.accent : T.text }}>{t.name}</span>
                        {isYou && <Tag c={T.accent} bg="rgba(0,255,224,.08)">YOU</Tag>}
                      </div>
                      <div style={{ textAlign: "right", fontFamily: mono, fontSize: 11, color: T.muted }}>{t.solves} solves</div>
                      <div style={{ textAlign: "right", fontFamily: mono, fontSize: 17, fontWeight: 700 }}>{t.score}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>

        <aside className="feed" style={{ background: T.surface }}>
          <div style={{ padding: "11px 14px", borderBottom: `1px solid ${T.border}`, fontFamily: mono, fontSize: 9, color: T.muted, letterSpacing: 2 }}>
            LIVE FEED
          </div>
          <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 7 }}>
            {feed.map((e, i) => (
              <div
                key={`${e.time}-${i}`}
                style={{
                  padding: "8px 10px",
                  borderRadius: 4,
                  border: `1px solid ${T.border}`,
                  opacity: Math.max(0.25, 1 - i * 0.06),
                }}
              >
                <div style={{ fontFamily: mono, fontSize: 8, color: T.muted, marginBottom: 2 }}>{e.time}</div>
                <div style={{ fontFamily: mono, fontSize: 10, lineHeight: 1.5, color: e.type === "solve" ? T.green : T.gold }}>
                  {e.msg}
                </div>
              </div>
            ))}
            {feed.length === 0 && (
              <div style={{ fontFamily: mono, fontSize: 10, color: T.muted, padding: 10 }}>waiting for events...</div>
            )}
          </div>
        </aside>
      </div>

      {showReg && (
        <RegisterModal
          onClose={() => setShowReg(false)}
          onRegister={(t) => {
            saveTeam(t);
            setShowReg(false);
          }}
        />
      )}
      {flagFor && <FlagModal challenge={flagFor} onClose={() => setFlagFor(null)} onSubmit={submit} />}
      {hintsFor && team && <HintChat challenge={hintsFor} token={team.token} onClose={() => setHintsFor(null)} />}
    </div>
  );
}
