import pytest

from ctf.hints.policy import PolicyConfig, TeamState, can_unlock_next


def state(**kw: object) -> TeamState:
    base: dict[str, object] = dict(
        unlocked=0, total=3, wrong_attempts=2, minutes_since_open=0, messages_since_unlock=2
    )
    base.update(kw)
    return TeamState(**base)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    ("kw", "allowed", "reason_part"),
    [
        ({}, True, "available"),
        ({"wrong_attempts": 0, "minutes_since_open": 10}, True, "available"),
        ({"wrong_attempts": 1, "minutes_since_open": 3}, False, "1 more wrong attempt"),
        ({"wrong_attempts": 0, "minutes_since_open": 9.2}, False, "in 1 minute"),
        ({"messages_since_unlock": 1}, False, "talk it through"),
        ({"messages_since_unlock": 0}, False, "talk it through"),
        ({"unlocked": 3}, False, "no hints left"),
        ({"solved": True}, False, "already solved"),
    ],
)
def test_rules(kw: dict[str, object], allowed: bool, reason_part: str) -> None:
    decision = can_unlock_next(state(**kw))
    assert decision.allowed is allowed
    assert reason_part in decision.reason


def test_thresholds_come_from_config() -> None:
    strict = PolicyConfig(min_wrong_attempts=5, min_minutes=60)
    assert not can_unlock_next(state(wrong_attempts=4, minutes_since_open=59), strict).allowed
    assert can_unlock_next(state(wrong_attempts=5), strict).allowed
