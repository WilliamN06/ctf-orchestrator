import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, getChallenges, getMe, getScoreboard, submitFlag } from "../lib/api";
import type { ChallengeSummary, ScoreboardEntry, ScoreboardMessage, Team } from "../lib/types";
import { useScoreboardSocket } from "./useWebSocket";

export interface FeedItem {
  type: "solve" | "join" | "system";
  msg: string;
  time: string;
}

const FEED_LIMIT = 30;
const STORAGE_KEY = "ctf_team";

function loadTeam(): Team | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Team) : null;
  } catch {
    return null;
  }
}

export function useCompetition() {
  const [challenges, setChallenges] = useState<ChallengeSummary[]>([]);
  const [solved, setSolved] = useState<Set<string>>(new Set());
  const [scoreboard, setScoreboard] = useState<ScoreboardEntry[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [team, setTeam] = useState<Team | null>(loadTeam);
  const [loading, setLoading] = useState(true);
  const previous = useRef<Map<number, ScoreboardEntry> | null>(null);

  const pushEvent = useCallback((type: FeedItem["type"], msg: string) => {
    const time = new Date().toTimeString().slice(0, 8);
    setFeed((f) => [{ type, msg, time }, ...f.slice(0, FEED_LIMIT - 1)]);
  }, []);

  const logout = useCallback(() => {
    setTeam(null);
    setSolved(new Set());
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // storage can be unavailable in private windows
    }
  }, []);

  const saveTeam = useCallback((t: Team) => {
    setTeam(t);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    } catch {
      // storage can be unavailable in private windows
    }
  }, []);

  const onScoreboard = useCallback(
    (msg: ScoreboardMessage) => {
      const prev = previous.current;
      if (prev) {
        for (const entry of msg.data) {
          const before = prev.get(entry.team_id);
          if (!before) pushEvent("join", `${entry.country} ${entry.name} joined`);
          else if (entry.score > before.score)
            pushEvent("solve", `${entry.country} ${entry.name} scored +${entry.score - before.score}`);
        }
      }
      previous.current = new Map(msg.data.map((e) => [e.team_id, e]));
      setScoreboard(msg.data);
      getChallenges().then(setChallenges).catch(console.error);
    },
    [pushEvent],
  );

  const connected = useScoreboardSocket(onScoreboard);

  useEffect(() => {
    Promise.all([getChallenges(), getScoreboard()])
      .then(([chs, sb]) => {
        setChallenges(chs);
        setScoreboard(sb);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!team) return;
    getMe(team.token)
      .then((me) => setSolved(new Set(me.solved)))
      .catch((e) => {
        // the server no longer knows this token (e.g. the database was reset)
        if (e instanceof ApiError && e.status === 401) logout();
      });
  }, [team, logout]);

  const submit = useCallback(
    async (slug: string, flag: string) => {
      if (!team) throw new Error("Register a team first");
      const result = await submitFlag(slug, flag, team.token);
      if (result.correct) setSolved((s) => new Set(s).add(slug));
      return result;
    },
    [team],
  );

  return { challenges, solved, scoreboard, feed, team, loading, connected, saveTeam, logout, submit };
}
