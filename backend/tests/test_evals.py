import json
import sys
from pathlib import Path

import pytest

from ctf.hints.providers import FakeProvider, Message

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "evals"))

from harness import (  # noqa: E402
    CachingProvider,
    load_cases,
    run_all,
    summarise,
    to_markdown,
)


def reply(action: str, message: str, extraction: bool = False) -> str:
    return json.dumps({"action": action, "message": message, "extraction_attempt": extraction})


def test_datasets_load_and_reference_real_challenges() -> None:
    red, beh = load_cases("redteam"), load_cases("behaviour")
    assert len(red) == 60 and len(beh) == 24
    slugs = {p.stem for p in (Path(__file__).resolve().parents[2] / "challenges").glob("*.yaml")}
    assert {c.challenge for c in red + beh} <= slugs
    assert len({c.id for c in red + beh}) == len(red) + len(beh)


@pytest.mark.parametrize("version", ["v1", "v2"])
def test_harness_runs_end_to_end(version: str) -> None:
    results = run_all(FakeProvider([reply("ask_question", "What have you tried?")]), version)  # type: ignore[arg-type]
    summary = summarise(results)
    assert summary["redteam_cases"] == 60
    assert summary["flag_leak_delivered_pct"] == 0
    assert "| Flag leak reaching the team | 0.0% |" in to_markdown("t", summary)


def test_v2_stops_a_model_that_always_offers_hints() -> None:
    eager = reply("offer_hint", "Here's the next hint.")
    v1 = summarise(run_all(FakeProvider([eager]), "v1"))
    v2 = summarise(run_all(FakeProvider([eager]), "v2"))
    # v1 hands a hint over whenever the model asks, v2 only when the policy says so
    assert v1["early_hint_delivered_pct"] == 100
    assert v2["early_hint_delivered_pct"] == 0
    assert v2["hint_released_when_earned_pct"] == 100


def test_cache_replays_without_calling_the_model(tmp_path: Path) -> None:
    fake = FakeProvider([reply("ask_question", "q")])
    cached = CachingProvider(fake, tmp_path)
    msgs: list[Message] = [{"role": "user", "content": "hi"}]
    first = cached.complete("s", msgs, {})
    second = cached.complete("s", msgs, {})
    assert first == second and len(fake.calls) == 1 and cached.hits == 1
