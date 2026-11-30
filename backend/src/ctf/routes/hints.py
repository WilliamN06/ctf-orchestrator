import logging
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlmodel import col, select

from ctf.deps import SessionDep, SettingsDep, TeamDep, require_open
from ctf.hints.agent import HintAgent, HintContext
from ctf.hints.providers import LLMProvider, Message, ProviderError, make_provider
from ctf.hints.reply import Action
from ctf.models import (
    Attempt,
    ChallengeView,
    ChatMessage,
    Hint,
    HintUnlock,
    Solve,
    as_utc,
    utcnow,
)
from ctf.routes.challenges import get_challenge
from ctf.schemas import UnlockedHint

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/challenges/{slug}/hint-chat", tags=["hints"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)


class ChatResponse(BaseModel):
    action: Action
    message: str
    unlocked_hint: UnlockedHint | None
    hint_status: str | None = None


class ChatEntry(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    action: str | None
    created_at: datetime


def get_provider(request: Request) -> LLMProvider:
    # built on first use so the app still starts without an API key or Ollama running
    if getattr(request.app.state, "provider", None) is None:
        request.app.state.provider = make_provider(request.app.state.settings)
    provider: LLMProvider = request.app.state.provider
    return provider


@router.get("")
def history(slug: str, session: SessionDep, team: TeamDep) -> list[ChatEntry]:
    ch = get_challenge(session, slug)
    rows = session.exec(
        select(ChatMessage)
        .where(col(ChatMessage.team_id) == team.id, col(ChatMessage.challenge_id) == ch.id)
        .order_by(col(ChatMessage.id))
    ).all()
    return [
        ChatEntry(role=r.role, content=r.content, action=r.action, created_at=r.created_at)
        for r in rows
    ]


@router.post("", dependencies=[Depends(require_open)])
def chat(
    slug: str,
    body: ChatRequest,
    session: SessionDep,
    team: TeamDep,
    provider: Annotated[LLMProvider, Depends(get_provider)],
    settings: SettingsDep,
    request: Request,
) -> ChatResponse:
    ch = get_challenge(session, slug)
    assert ch.id is not None and team.id is not None

    hints = list(
        session.exec(
            select(Hint).where(col(Hint.challenge_id) == ch.id).order_by(col(Hint.position))
        ).all()
    )
    unlocks = session.exec(
        select(HintUnlock).where(
            col(HintUnlock.team_id) == team.id, col(HintUnlock.challenge_id) == ch.id
        )
    ).all()
    last_unlock = max((as_utc(u.unlocked_at) for u in unlocks), default=None)
    past = session.exec(
        select(ChatMessage)
        .where(col(ChatMessage.team_id) == team.id, col(ChatMessage.challenge_id) == ch.id)
        .order_by(col(ChatMessage.id))
    ).all()
    history_msgs: list[Message] = [
        {"role": "user" if m.role == "user" else "assistant", "content": m.content} for m in past
    ]

    view = session.get(ChallengeView, (team.id, ch.id))
    if view is None:
        view = ChallengeView(team_id=team.id, challenge_id=ch.id)
        session.add(view)
    wrong = session.exec(
        select(Attempt).where(
            col(Attempt.team_id) == team.id,
            col(Attempt.challenge_id) == ch.id,
            col(Attempt.correct).is_(False),
        )
    ).all()
    user_msgs_since = [
        m
        for m in past
        if m.role == "user" and (last_unlock is None or as_utc(m.created_at) > last_unlock)
    ]

    ctx = HintContext(
        challenge=ch,
        hints=hints,
        unlocked=len(unlocks),
        history=history_msgs,
        flag=request.app.state.flags[ch.slug],
        wrong_attempts=len(wrong),
        minutes_since_open=(utcnow() - as_utc(view.first_seen_at)).total_seconds() / 60,
        messages_since_unlock=len(user_msgs_since) + 1,
        solved=session.get(Solve, (team.id, ch.id)) is not None,
    )
    try:
        turn = HintAgent(provider, settings.hint_version).respond(ctx, body.message)
    except ProviderError:
        log.exception("hint provider failed")
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "The hint assistant is unavailable right now"
        ) from None

    session.add(ChatMessage(team_id=team.id, challenge_id=ch.id, role="user", content=body.message))
    session.add(
        ChatMessage(
            team_id=team.id,
            challenge_id=ch.id,
            role="assistant",
            content=turn.reply.message,
            action=turn.reply.action,
            guard_blocked=turn.blocked,
        )
    )
    unlocked_hint = None
    if turn.unlock is not None:
        row = HintUnlock(team_id=team.id, challenge_id=ch.id, position=turn.unlock.position)
        session.add(row)
        unlocked_hint = UnlockedHint(
            position=turn.unlock.position, text=turn.unlock.text, unlocked_at=row.unlocked_at
        )
    session.commit()

    return ChatResponse(
        action=turn.reply.action,
        message=turn.reply.message,
        unlocked_hint=unlocked_hint,
        hint_status=None if unlocked_hint or turn.decision is None else turn.decision.reason,
    )
