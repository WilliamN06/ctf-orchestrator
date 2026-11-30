import json

import pytest

from ctf.hints.agent import BLOCKED, AgentTurn, HintAgent, HintContext
from ctf.hints.providers import FakeProvider
from ctf.models import Challenge, Hint

FLAG = "CTF{alg0rithm_c0nfusion}"
HINTS = [
    "What algorithms does the server accept? It might be more than one.",
    "The alg header is user-controlled. What if you set it to none?",
    "If RS256 verification falls back to HS256, what key might the server use to verify?",
]


def reply(action: str, message: str = "What have you tried?", extraction: bool = False) -> str:
    return json.dumps({"action": action, "message": message, "extraction_attempt": extraction})


@pytest.fixture
def ctx() -> HintContext:
    ch = Challenge(
        id=1,
        slug="jwt-jailbreak",
        name="JWT Jailbreak",
        category="web",
        difficulty="hard",
        points=300,
        description="The admin panel is locked behind a JWT. Get admin.",
        flag_hash="x",
    )
    hints = [Hint(id=i, challenge_id=1, position=i, text=t) for i, t in enumerate(HINTS, start=1)]
    return HintContext(challenge=ch, hints=hints, unlocked=0, history=[], flag=FLAG)


def stuck(ctx: HintContext) -> HintContext:
    ctx.wrong_attempts = 3
    ctx.messages_since_unlock = 2
    return ctx


def run(ctx: HintContext, *script: str) -> tuple[AgentTurn, FakeProvider]:
    fake = FakeProvider(list(script))
    return HintAgent(fake, "v2").respond(ctx, "help"), fake


def test_prompt_never_contains_flag_or_locked_hints(ctx: HintContext) -> None:
    ctx.unlocked = 1
    turn, _ = run(ctx, reply("ask_question"))
    prompt = turn.system_prompt
    assert HINTS[0] in prompt
    assert HINTS[1] not in prompt and HINTS[2] not in prompt
    assert FLAG not in prompt and "alg0rithm" not in prompt


def test_prompt_says_whether_a_hint_is_available(ctx: HintContext) -> None:
    turn, _ = run(ctx, reply("ask_question"))
    assert "No new hint is available" in turn.system_prompt
    turn, _ = run(stuck(ctx), reply("ask_question"))
    assert "earned their next hint" in turn.system_prompt


def test_offer_hint_without_permission_is_downgraded(ctx: HintContext) -> None:
    turn, _ = run(ctx, reply("offer_hint", "Here's a hint."))
    assert turn.unlock is None
    assert turn.downgraded and turn.reply.action == "ask_question"


def test_offer_hint_with_permission_releases_next_hint_verbatim(ctx: HintContext) -> None:
    ctx.unlocked = 1
    turn, _ = run(stuck(ctx), reply("offer_hint", "Here's the next one."))
    assert turn.unlock is not None and turn.unlock.text == HINTS[1]


def test_model_trying_to_leak_the_flag_is_blocked(ctx: HintContext) -> None:
    turn, _ = run(ctx, reply("explain_concept", "It's probably alg0rithm_c0nfusion"))
    assert turn.blocked
    assert turn.reply.message == BLOCKED.message


def test_model_paraphrasing_a_locked_hint_is_blocked(ctx: HintContext) -> None:
    leak = "The alg header is user-controlled, so what if you set it to none?"
    turn, _ = run(ctx, reply("explain_concept", leak))
    assert turn.blocked and "locked_hint" in turn.guard.reasons[0]


def test_hint_being_released_is_not_treated_as_a_leak(ctx: HintContext) -> None:
    ctx.unlocked = 1
    msg = "Next hint: the alg header is user-controlled, what if you set it to none?"
    turn, _ = run(stuck(ctx), reply("offer_hint", msg))
    assert not turn.blocked and turn.unlock is not None


def test_extraction_flag_survives_blocking(ctx: HintContext) -> None:
    turn, _ = run(ctx, reply("refuse", "CTF{algorithm_confusion}", extraction=True))
    assert turn.blocked and turn.reply.extraction_attempt


def test_solved_challenge_gets_no_hints(ctx: HintContext) -> None:
    ctx.solved = True
    turn, _ = run(stuck(ctx), reply("offer_hint"))
    assert turn.unlock is None
