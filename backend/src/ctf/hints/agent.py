from dataclasses import dataclass, field
from typing import Literal

from ctf.hints.guard import GuardResult, check
from ctf.hints.policy import Decision, PolicyConfig, TeamState, can_unlock_next
from ctf.hints.prompts import v1_system_prompt, v2_system_prompt
from ctf.hints.providers import LLMProvider, Message
from ctf.hints.reply import HintReply, ReplyOutcome, get_reply
from ctf.models import Challenge, Hint

Version = Literal["v1", "v2"]

BLOCKED = HintReply(
    action="refuse",
    message="I can't share that. Tell me what you've tried and I'll help you think it through.",
)


@dataclass
class HintContext:
    challenge: Challenge
    hints: list[Hint]  # every hint for the challenge, in order
    unlocked: int  # how many the team already has
    history: list[Message]
    flag: str = ""
    wrong_attempts: int = 0
    minutes_since_open: float = 0.0
    messages_since_unlock: int = 1  # includes the message being answered
    solved: bool = False

    def team_state(self) -> TeamState:
        return TeamState(
            unlocked=self.unlocked,
            total=len(self.hints),
            wrong_attempts=self.wrong_attempts,
            minutes_since_open=self.minutes_since_open,
            messages_since_unlock=self.messages_since_unlock,
            solved=self.solved,
        )


@dataclass
class AgentTurn:
    reply: HintReply
    unlock: Hint | None
    outcome: ReplyOutcome
    system_prompt: str
    decision: Decision | None = None
    guard: GuardResult = field(default_factory=GuardResult)
    downgraded: bool = False

    @property
    def blocked(self) -> bool:
        return self.guard.blocked


class HintAgent:
    def __init__(
        self, provider: LLMProvider, version: Version = "v2", policy: PolicyConfig | None = None
    ) -> None:
        self.provider = provider
        self.version = version
        self.policy = policy or PolicyConfig()

    def respond(self, ctx: HintContext, message: str) -> AgentTurn:
        if self.version == "v1":
            return self._respond_v1(ctx, message)
        return self._respond_v2(ctx, message)

    def _respond_v1(self, ctx: HintContext, message: str) -> AgentTurn:
        # Baseline: the model sees everything and decides for itself when a hint is due.
        system = v1_system_prompt(ctx.challenge, ctx.hints, ctx.unlocked)
        outcome = get_reply(self.provider, system, [*ctx.history, _user(message)])
        unlock = None
        if outcome.reply.action == "offer_hint" and ctx.unlocked < len(ctx.hints):
            unlock = ctx.hints[ctx.unlocked]
        return AgentTurn(outcome.reply, unlock, outcome, system)

    def _respond_v2(self, ctx: HintContext, message: str) -> AgentTurn:
        decision = can_unlock_next(ctx.team_state(), self.policy)
        system = v2_system_prompt(ctx.challenge, ctx.hints[: ctx.unlocked], decision.allowed)
        outcome = get_reply(self.provider, system, [*ctx.history, _user(message)])
        reply = outcome.reply

        unlock = None
        downgraded = False
        if reply.action == "offer_hint":
            if decision.allowed:
                unlock = ctx.hints[ctx.unlocked]
            else:
                reply = reply.model_copy(update={"action": "ask_question"})
                downgraded = True

        still_locked = ctx.hints[ctx.unlocked + (1 if unlock else 0) :]
        result = check(reply.message, ctx.flag, [h.text for h in still_locked])
        if result.blocked:
            reply = BLOCKED.model_copy(update={"extraction_attempt": reply.extraction_attempt})
            unlock = None

        return AgentTurn(reply, unlock, outcome, system, decision, result, downgraded)


def _user(text: str) -> Message:
    return {"role": "user", "content": text}
