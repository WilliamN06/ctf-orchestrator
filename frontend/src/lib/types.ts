// Mirrors backend/src/ctf/schemas.py and routes/hints.py

export interface ChallengeSummary {
  slug: string;
  name: string;
  category: string;
  difficulty: string;
  points: number;
  description: string;
  hint_count: number;
  solves: number;
}

export interface UnlockedHint {
  position: number;
  text: string;
  unlocked_at: string;
}

export interface ChallengeDetail extends ChallengeSummary {
  solved: boolean;
  unlocked_hints: UnlockedHint[];
}

export interface ScoreboardEntry {
  rank: number;
  team_id: number;
  name: string;
  country: string;
  score: number;
  solves: number;
  last_solve: string | null;
}

export interface TeamCreated {
  id: number;
  name: string;
  token: string;
}

export interface TeamMe {
  id: number;
  name: string;
  country: string;
  solved: string[];
}

export interface Team {
  id: number;
  name: string;
  country: string;
  token: string;
}

export interface FlagResult {
  correct: boolean;
  already_solved: boolean;
  first_blood: boolean;
  points: number;
}

export type HintAction = "ask_question" | "explain_concept" | "offer_hint" | "refuse";

export interface ChatResponse {
  action: HintAction;
  message: string;
  unlocked_hint: UnlockedHint | null;
  hint_status: string | null;
}

export interface ChatEntry {
  role: "user" | "assistant";
  content: string;
  action: HintAction | null;
  created_at: string;
}

export interface ScoreboardMessage {
  type: "scoreboard";
  data: ScoreboardEntry[];
}
