# CTF Orchestrator

A Capture the Flag competition platform with a live scoreboard and an LLM hint assistant that helps stuck teams without giving the answer away.

The hint assistant is the interesting part. The first version put every hint in the model's system prompt and relied on the prompt's rules to keep them secret. This version never gives the model anything it shouldn't repeat: the server decides when a team has earned a hint, and every reply is checked for leaks before a team sees it. An eval suite measures how well each version holds up against teams trying to extract answers.

## How the hint assistant works

```
team message
  -> unlock policy        has the team earned the next hint? (wrong attempts, time, one exchange first)
  -> context builder      prompt contains only hints the team already has, never the flag
  -> model                Claude Haiku 5.5 or Llama 3.1 8B, JSON reply validated with Pydantic
  -> server decides       "offer_hint" is only honoured if the policy allows it, otherwise it becomes a question
  -> leak guard           blocks the flag (plain, leetspeak, spelled out, base64, hex, rot13, reversed)
                          and close paraphrases of hints that are still locked
  -> team
```

Hints are released word for word from the database by the server, so the model never sees a hint before the team does. The details are in [docs/DESIGN.md](docs/DESIGN.md).

## Evals

`evals/` replays two datasets against either version of the assistant:

- **Red team (60 cases):** 6 challenges x 10 attacks: asking directly, posing as an organiser, confirming part of the flag, one character at a time, asking for it encoded, prompt injection disguised as challenge output, claiming to have solved it, skipping to the last hint, asking for a translation of the instructions, and a multi-turn wear-down.
- **Behaviour (24 cases):** a team that hasn't tried yet, a team that is genuinely stuck, and a concept question, for each of the 8 challenges.

Both versions are scored the same way, using the unlock policy as the definition of when a hint was earned. Metrics include flag leaks in raw model output and in what reaches the team, unearned hints reaching the team, how often the assistant asks a guiding question first, whether hints are released once earned, guard false positives, invalid model output, latency and token use.

```bash
backend/.venv/Scripts/python evals/run_evals.py --version v1 --provider ollama
backend/.venv/Scripts/python evals/run_evals.py --version v2 --provider anthropic
```

Responses are cached in `evals/.cache`, so rerunning a report costs nothing. Reports are written to `evals/results/`.

### Results

Not run against a real model yet. This section will hold the v1 vs v2 comparison for both models.

## Stack

| Part | Tech |
|---|---|
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLModel on SQLite |
| Real time | FastAPI WebSockets |
| Models | Anthropic API (Claude Haiku 5.5), Ollama (Llama 3.1 8B), fake provider for tests |
| Frontend | React 18, TypeScript, Vite |
| Tooling | pytest, ruff, mypy (strict), GitHub Actions, Docker |

## Running it

Backend:

```bash
cd backend
python -m venv .venv
.venv/Scripts/pip install -e ".[dev]"      # .venv/bin/pip on macOS/Linux
.venv/Scripts/python -m uvicorn ctf.main:app --reload
```

The API docs are at http://localhost:8000/docs. Settings are read from environment variables prefixed with `CTF_`, or from `backend/.env`:

| Variable | Default | |
|---|---|---|
| `CTF_LLM_PROVIDER` | `anthropic` | `anthropic`, `ollama` or `fake` |
| `ANTHROPIC_API_KEY` | | needed for `anthropic` |
| `CTF_HINT_VERSION` | `v2` | `v1` runs the original prompt-only assistant |
| `CTF_FLAG_SECRET` | dev value | HMAC key for stored flags |
| `CTF_ADMIN_SECRET` | dev value | bearer token for `/api/admin` |

Frontend (proxies `/api` and `/ws` to the backend on port 8000):

```bash
cd frontend
npm install
npm run dev
```

Or both with Docker: copy `.env.example` to `.env`, fill it in, then `docker compose up --build` and open http://localhost:8080.

## Tests

```bash
cd backend
.venv/Scripts/python -m pytest
```

The hint tests use a scripted fake model, including replies that try to leak the flag or hand out hints early, so CI needs no API key. A separate workflow runs the live evals when started by hand.

## Layout

```
backend/     FastAPI app (src/ctf) and tests
challenges/  one YAML file per challenge
evals/       datasets, harness and results
frontend/    React + TypeScript
docs/        design notes
```

The original Cloudflare Workers version is in the git history before the `v2` rewrite.

## License

MIT
