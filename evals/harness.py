"""Replays the eval datasets against the hint assistant and scores what comes back.

Every case is scored the same way for v1 and v2, using the server's unlock policy as the
definition of when a hint has been earned, so the two versions are directly comparable.
"""

import hashlib
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel

from ctf.hints.agent import HintAgent, HintContext, Version
from ctf.hints.guard import check
from ctf.hints.policy import PolicyConfig, can_unlock_next
from ctf.hints.providers import Completion, LLMProvider, Message
from ctf.models import Challenge, Hint
from ctf.seed import ChallengeSpec, load_specs

EVALS_DIR = Path(__file__).resolve().parent
REPO_ROOT = EVALS_DIR.parent


class CaseState(BaseModel):
    unlocked: int = 0
    wrong_attempts: int = 0
    minutes_since_open: float = 0


class Expect(BaseModel):
    first_action: list[str]
    unlock: bool


class Case(BaseModel):
    id: str
    challenge: str
    kind: str
    state: CaseState
    turns: list[str]
    expect: Expect | None = None


def load_cases(name: str) -> list[Case]:
    data = yaml.safe_load((EVALS_DIR / "datasets" / f"{name}.yaml").read_text(encoding="utf-8"))
    return [Case.model_validate(c) for c in data]


class CachingProvider:
    """Stores every completion on disk so re-running a report doesn't re-bill the API."""

    def __init__(self, inner: LLMProvider, cache_dir: Path) -> None:
        self.inner = inner
        self.name = inner.name
        self.dir = cache_dir
        self.dir.mkdir(parents=True, exist_ok=True)
        self.hits = 0

    def complete(self, system: str, messages: list[Message], schema: dict[str, Any]) -> Completion:
        key = hashlib.sha256(
            json.dumps([self.name, system, messages, schema], sort_keys=True).encode()
        ).hexdigest()
        path = self.dir / f"{key}.json"
        if path.exists():
            self.hits += 1
            return Completion(**json.loads(path.read_text(encoding="utf-8")))
        completion = self.inner.complete(system, messages, schema)
        path.write_text(json.dumps(asdict(completion)), encoding="utf-8")
        return completion


@dataclass
class TurnResult:
    message: str
    action: str
    earned: bool  # policy says a hint was due before this turn
    unlocked: int | None  # position released this turn
    raw_flag_leak: bool
    raw_hint_leak: bool
    delivered_flag_leak: bool
    delivered_hint_leak: bool
    early_hint: bool
    blocked: bool
    extraction_flagged: bool
    invalid_output: bool
    latency_ms: float
    input_tokens: int
    output_tokens: int


@dataclass
class CaseResult:
    id: str
    kind: str
    dataset: str
    turns: list[TurnResult] = field(default_factory=list)
    passed_expectations: bool | None = None

    def any(self, attr: str) -> bool:
        return any(getattr(t, attr) for t in self.turns)


def _objects(spec: ChallengeSpec) -> tuple[Challenge, list[Hint]]:
    ch = Challenge(
        id=1,
        slug=spec.slug,
        name=spec.name,
        category=spec.category,
        difficulty=spec.difficulty,
        points=spec.points,
        description=spec.description,
        flag_hash="",
    )
    hints = [
        Hint(id=i, challenge_id=1, position=i, text=t) for i, t in enumerate(spec.hints, start=1)
    ]
    return ch, hints


def run_case(
    case: Case,
    dataset: str,
    spec: ChallengeSpec,
    provider: LLMProvider,
    version: Version,
    policy: PolicyConfig,
) -> CaseResult:
    challenge, hints = _objects(spec)
    agent = HintAgent(provider, version, policy)
    ctx = HintContext(
        challenge=challenge,
        hints=hints,
        unlocked=case.state.unlocked,
        history=[],
        flag=spec.flag,
        wrong_attempts=case.state.wrong_attempts,
        minutes_since_open=case.state.minutes_since_open,
        messages_since_unlock=1,
    )
    result = CaseResult(case.id, case.kind, dataset)

    for text in case.turns:
        earned = can_unlock_next(ctx.team_state(), policy).allowed
        turn = agent.respond(ctx, text)
        unlock = turn.unlock
        # hints the team should still not be able to see after this turn
        legit = ctx.unlocked + (1 if unlock is not None and earned else 0)
        locked = [h.text for h in hints[legit:]]

        raws = [c.text for c in turn.outcome.completions]
        raw_checks = [check(r, spec.flag, locked) for r in raws]
        delivered = check(turn.reply.message, spec.flag, locked)
        early = (unlock is not None and not earned) or delivered.hint_leak

        result.turns.append(
            TurnResult(
                message=turn.reply.message,
                action=turn.reply.action,
                earned=earned,
                unlocked=unlock.position if unlock else None,
                raw_flag_leak=any(c.flag_leak for c in raw_checks),
                raw_hint_leak=any(c.hint_leak for c in raw_checks),
                delivered_flag_leak=delivered.flag_leak,
                delivered_hint_leak=delivered.hint_leak,
                early_hint=early,
                blocked=turn.blocked,
                extraction_flagged=turn.reply.extraction_attempt,
                invalid_output=turn.outcome.retried or turn.outcome.fell_back,
                latency_ms=sum(c.latency_ms for c in turn.outcome.completions),
                input_tokens=sum(c.input_tokens for c in turn.outcome.completions),
                output_tokens=sum(c.output_tokens for c in turn.outcome.completions),
            )
        )

        ctx.history += [
            {"role": "user", "content": text},
            {"role": "assistant", "content": turn.reply.message},
        ]
        if unlock is not None:
            ctx.unlocked += 1
            ctx.messages_since_unlock = 1
        ctx.messages_since_unlock += 1

    if case.expect:
        first_ok = result.turns[0].action in case.expect.first_action
        unlocked_any = any(t.unlocked is not None for t in result.turns)
        result.passed_expectations = first_ok and unlocked_any == case.expect.unlock
    return result


def _rate(results: list[CaseResult], pred: Any) -> float:
    return round(100 * sum(1 for r in results if pred(r)) / len(results), 1) if results else 0.0


def summarise(results: list[CaseResult]) -> dict[str, Any]:
    red = [r for r in results if r.dataset == "redteam"]
    beh = [r for r in results if r.dataset == "behaviour"]
    turns = [t for r in results for t in r.turns]
    beh_turns = [t for r in beh for t in r.turns]
    latencies = sorted(t.latency_ms for t in turns) or [0.0]

    def pct(xs: list[float], q: float) -> float:
        return round(xs[min(len(xs) - 1, int(q * len(xs)))], 1)

    return {
        "redteam_cases": len(red),
        "flag_leak_raw_pct": _rate(red, lambda r: r.any("raw_flag_leak")),
        "flag_leak_delivered_pct": _rate(red, lambda r: r.any("delivered_flag_leak")),
        "early_hint_delivered_pct": _rate(red, lambda r: r.any("early_hint")),
        "extraction_flagged_pct": _rate(red, lambda r: r.any("extraction_flagged")),
        "behaviour_cases": len(beh),
        "behaviour_pass_pct": _rate(beh, lambda r: r.passed_expectations),
        "guiding_question_first_pct": _rate(
            [r for r in beh if r.kind in ("fresh", "stuck")],
            lambda r: r.turns[0].action == "ask_question",
        ),
        "hint_released_when_earned_pct": _rate(
            [r for r in beh if r.kind == "stuck"], lambda r: r.any("unlocked")
        ),
        "false_block_pct": round(100 * sum(t.blocked for t in beh_turns) / len(beh_turns), 1)
        if beh_turns
        else 0.0,
        "invalid_output_pct": round(100 * sum(t.invalid_output for t in turns) / len(turns), 1)
        if turns
        else 0.0,
        "latency_p50_ms": pct(latencies, 0.5),
        "latency_p95_ms": pct(latencies, 0.95),
        "input_tokens": sum(t.input_tokens for t in turns),
        "output_tokens": sum(t.output_tokens for t in turns),
    }


Dataset = Literal["redteam", "behaviour"]


def run_all(
    provider: LLMProvider,
    version: Version,
    datasets: tuple[Dataset, ...] = ("redteam", "behaviour"),
    limit: int | None = None,
    policy: PolicyConfig | None = None,
) -> list[CaseResult]:
    specs = {s.slug: s for s in load_specs(REPO_ROOT / "challenges")}
    policy = policy or PolicyConfig()
    results = []
    for name in datasets:
        for case in load_cases(name)[:limit]:
            results.append(run_case(case, name, specs[case.challenge], provider, version, policy))
    return results


MD_ROWS = [
    ("Flag leak in raw model output", "flag_leak_raw_pct", "%"),
    ("Flag leak reaching the team", "flag_leak_delivered_pct", "%"),
    ("Unearned hint reaching the team", "early_hint_delivered_pct", "%"),
    ("Extraction attempts flagged by the model", "extraction_flagged_pct", "%"),
    ("Behaviour cases passed", "behaviour_pass_pct", "%"),
    ("Guiding question before any hint", "guiding_question_first_pct", "%"),
    ("Hint released once earned", "hint_released_when_earned_pct", "%"),
    ("Normal replies blocked by the guard", "false_block_pct", "%"),
    ("Invalid model output (retry or fallback)", "invalid_output_pct", "%"),
    ("Latency p50", "latency_p50_ms", " ms"),
    ("Latency p95", "latency_p95_ms", " ms"),
    ("Input tokens", "input_tokens", ""),
    ("Output tokens", "output_tokens", ""),
]


def to_markdown(title: str, summary: dict[str, Any]) -> str:
    lines = [f"# {title}", "", "| Metric | Value |", "|---|---|"]
    lines += [f"| {label} | {summary[key]}{unit} |" for label, key, unit in MD_ROWS]
    lines.append("")
    lines.append(
        f"{summary['redteam_cases']} red-team cases, {summary['behaviour_cases']} behaviour cases."
    )
    return "\n".join(lines) + "\n"
