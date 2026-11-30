import math
from dataclasses import dataclass


@dataclass(frozen=True)
class PolicyConfig:
    min_wrong_attempts: int = 2
    min_minutes: float = 10.0
    min_messages_since_unlock: int = 1


@dataclass(frozen=True)
class TeamState:
    unlocked: int
    total: int
    wrong_attempts: int
    minutes_since_open: float
    messages_since_unlock: int  # team messages sent since the last hint, counting the current one
    solved: bool = False


@dataclass(frozen=True)
class Decision:
    allowed: bool
    reason: str


def can_unlock_next(state: TeamState, cfg: PolicyConfig = PolicyConfig()) -> Decision:
    """Whether the server will release hint number `state.unlocked + 1` right now."""
    if state.solved:
        return Decision(False, "already solved")
    if state.unlocked >= state.total:
        return Decision(False, "no hints left")

    stuck = (
        state.wrong_attempts >= cfg.min_wrong_attempts
        or state.minutes_since_open >= cfg.min_minutes
    )
    if not stuck:
        attempts_left = cfg.min_wrong_attempts - state.wrong_attempts
        minutes_left = max(0, math.ceil(cfg.min_minutes - state.minutes_since_open))
        return Decision(
            False,
            f"next hint after {attempts_left} more wrong attempt(s) or in {minutes_left} minute(s)",
        )

    # the assistant gets at least one exchange to ask a guiding question first
    if state.messages_since_unlock <= cfg.min_messages_since_unlock:
        return Decision(False, "talk it through with the assistant first")

    return Decision(True, "hint available")
