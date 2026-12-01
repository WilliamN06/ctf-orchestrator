import type {
  ChallengeDetail,
  ChallengeSummary,
  ChatEntry,
  ChatResponse,
  FlagResult,
  ScoreboardEntry,
  TeamCreated,
  TeamMe,
} from "./types";

const BASE = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter: number | null = null,
  ) {
    super(message);
  }
}

function describe(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  // FastAPI validation errors come back as a list
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return `HTTP ${status}`;
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const retry = res.headers.get("Retry-After");
    throw new ApiError(describe(body?.detail, res.status), res.status, retry ? Number(retry) : null);
  }
  return body as T;
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const getChallenges = () => request<ChallengeSummary[]>("/api/challenges");
export const getScoreboard = () => request<ScoreboardEntry[]>("/api/scoreboard");

export const registerTeam = (name: string, country: string) =>
  request<TeamCreated>("/api/teams", post({ name, country }));

export const getMe = (token: string) => request<TeamMe>("/api/teams/me", {}, token);

export const getChallenge = (slug: string, token: string) =>
  request<ChallengeDetail>(`/api/challenges/${slug}`, {}, token);

export const submitFlag = (slug: string, flag: string, token: string) =>
  request<FlagResult>(`/api/challenges/${slug}/submit`, post({ flag }), token);

export const getHintChat = (slug: string, token: string) =>
  request<ChatEntry[]>(`/api/challenges/${slug}/hint-chat`, {}, token);

export const sendHintChat = (slug: string, message: string, token: string) =>
  request<ChatResponse>(`/api/challenges/${slug}/hint-chat`, post({ message }), token);
