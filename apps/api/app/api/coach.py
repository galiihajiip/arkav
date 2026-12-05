"""M7 coach (Block 13, ADR-0017): today's adaptive plan with reasons, education Q&A, weekly caregiver summary,
therapist session digest, motivational message, and the LLM usage report for admins.

The LLM is optional everywhere: it is used only when an operator configured a provider *and* the patient granted the
`ai_summary` consent; otherwise every endpoint answers from templates with the same facts.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.core.authz import Perm
from app.core.deps import Access, AdminUser, CurrentUser, SessionDep, check_access, consent_granted, require
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import Alert, ExerciseAttempt, LlmCall, PlanDecision, Rep, SymptomCheck, TrainingSession
from app.schemas.common import Strict
from app.services import plan as plan_service
from app.services import reports
from app.services.llm import coach, templates

router = APIRouter(prefix="/api/v1", tags=["coach"], responses=ERROR_RESPONSES)
Lang = Literal["id", "en"]


class DoseOut(BaseModel):
    level: int
    sets: int
    reps: int


class PlanItemOut(BaseModel):
    exercise_slug: str
    action: Literal["start", "progress", "hold", "regress", "rest"]
    rule: str
    reason: str = Field(description="i18n key suffix: coach.reason.<reason>")
    params: dict[str, int | float | str]
    dose: DoseOut
    prescribed: DoseOut
    item: dict


class PlanOut(BaseModel):
    day: date
    programme_version: int | None
    items: list[PlanItemOut]


class PlanHistoryOut(BaseModel):
    day: date
    exercise_slug: str
    action: str
    rule: str
    reason: str
    params: dict[str, int | float | str]
    dose: DoseOut
    prescribed: DoseOut


class AskIn(Strict):
    question: str = Field(min_length=2, max_length=600)
    lang: Lang = "id"


class SourceOut(BaseModel):
    id: str
    title: str
    route: str


class CoachReplyOut(BaseModel):
    text: str
    route: Literal["llm", "template", "emergency", "clinician", "blocked"]
    sources: list[SourceOut] = []
    model: str | None = None
    ai: bool = Field(description="True when an LLM worded this reply (shown to the user)")
    safety_note: str | None = Field(
        None, description="Shown with every education answer: sudden symptoms → call 119"
    )


def _out(r: coach.Reply) -> CoachReplyOut:
    return CoachReplyOut(
        text=r.text,
        route=r.route,
        sources=[SourceOut(**s) for s in r.sources],
        model=r.model,
        ai=r.route == "llm",
        safety_note=r.safety_note,
    )


async def _ai_allowed(db, patient_id: uuid.UUID) -> bool:
    return await consent_granted(db, patient_id, "ai_summary")


@router.get("/patients/{patient_id}/plan/today", response_model=PlanOut)
async def plan_today(db: SessionDep, acc: Access = require(Perm.programme_read)) -> PlanOut:
    """Today's dose for each prescribed exercise, decided by explainable rules within the therapist's limits."""
    return PlanOut(**await plan_service.today_plan(db, acc.patient_id))


@router.get("/patients/{patient_id}/plan/history", response_model=list[PlanHistoryOut])
async def plan_history(
    db: SessionDep, acc: Access = require(Perm.programme_read), days: int = Query(14, ge=1, le=90)
) -> list[PlanHistoryOut]:
    return [
        PlanHistoryOut.model_validate(p, from_attributes=True)
        for p in await plan_service.history(db, acc.patient_id, days)
    ]


@router.post("/patients/{patient_id}/coach/ask", response_model=CoachReplyOut)
async def ask(body: AskIn, db: SessionDep, acc: Access = require(Perm.programme_read)) -> CoachReplyOut:
    """Education questions. Emergencies and medical questions get fixed safety messages and never reach an LLM."""
    if not await _ai_allowed(db, acc.patient_id):
        # Same routing and sources, worded by templates only.
        from app.services.llm.provider import OffProvider, get_provider, set_provider

        prev = get_provider()
        set_provider(OffProvider())
        try:
            r = await coach.ask(db, body.question, body.lang, user_id=acc.user.id, patient_id=acc.patient_id)
        finally:
            set_provider(prev)
        return _out(r)
    return _out(await coach.ask(db, body.question, body.lang, user_id=acc.user.id, patient_id=acc.patient_id))


async def _week_metrics(db, patient_id: uuid.UUID) -> dict:
    today = plan_service.wib_today()
    cur = await reports.build(db, patient_id, today - timedelta(days=6), today)
    prev = await reports.build(db, patient_id, today - timedelta(days=13), today - timedelta(days=7))
    acts = (
        await db.execute(
            select(PlanDecision.action, func.count())
            .where(PlanDecision.patient_id == patient_id, PlanDecision.day >= today - timedelta(days=6))
            .group_by(PlanDecision.action)
        )
    ).all()
    open_alerts = (
        await db.execute(
            select(func.count()).where(Alert.patient_id == patient_id, Alert.acknowledged_at.is_(None))
        )
    ).scalar()
    a = dict(acts)
    return {
        "sessions": cur["sessions"],
        "active_days": len(cur["active_days"]),
        "reps": cur["total_reps"],
        "prev_reps": prev["total_reps"],
        "mean_pain": cur["symptoms"]["mean_pain"],
        "progress": a.get("progress", 0),
        "regress": a.get("regress", 0),
        "open_alerts": int(open_alerts or 0),
    }


@router.get("/patients/{patient_id}/coach/weekly-summary", response_model=CoachReplyOut)
async def weekly_summary(
    db: SessionDep, acc: Access = require(Perm.reports_read), lang: Lang = "id"
) -> CoachReplyOut:
    """Plain-language summary of the last 7 days for the family (numbers only; no names sent anywhere)."""
    m = await _week_metrics(db, acc.patient_id)
    draft = templates.weekly_summary(m, lang)
    if not await _ai_allowed(db, acc.patient_id):
        return _out(coach.Reply(draft, "template"))
    r = await coach.word_facts(
        db,
        "weekly_summary",
        m,
        draft,
        lang,
        user_id=acc.user.id,
        patient_id=acc.patient_id,
        task="This is for the patient's family.",
    )
    return _out(r)


@router.get("/sessions/{session_id}/digest", response_model=CoachReplyOut)
async def session_digest(
    session_id: uuid.UUID, user: CurrentUser, db: SessionDep, lang: Lang = "id"
) -> CoachReplyOut:
    """Short digest of one session for the therapist (numbers only)."""
    s = await db.get(TrainingSession, session_id)
    if s is None:
        raise AppError(404, ErrorCode.not_found)
    try:
        await check_access(db, user, s.patient_id, Perm.recordings_read)
    except AppError:
        raise AppError(404, ErrorCode.not_found) from None
    attempts = (
        (await db.execute(select(ExerciseAttempt).where(ExerciseAttempt.session_id == s.id))).scalars().all()
    )
    rows = []
    for a in attempts:
        abst = (
            await db.execute(select(func.count()).where(Rep.attempt_id == a.id, Rep.abstained.is_(True)))
        ).scalar()
        rows.append(
            {
                "slug": a.exercise_slug,
                "done": a.reps_completed,
                "partial": a.reps_partial,
                "abstained": int(abst or 0),
            }
        )
    pain = (
        await db.execute(
            select(SymptomCheck.pain)
            .where(SymptomCheck.session_id == s.id, SymptomCheck.pain.is_not(None))
            .limit(1)
        )
    ).scalar_one_or_none()
    m = {"attempts": rows, "pain": pain}
    draft = templates.session_digest(m, lang)
    if not await _ai_allowed(db, s.patient_id):
        return _out(coach.Reply(draft, "template"))
    r = await coach.word_facts(
        db,
        "session_digest",
        m,
        draft,
        lang,
        user_id=user.id,
        patient_id=s.patient_id,
        words=80,
        task="This is for the patient's therapist; be factual and concise.",
    )
    return _out(r)


@router.get("/patients/{patient_id}/coach/motivation", response_model=CoachReplyOut)
async def motivation(
    db: SessionDep, acc: Access = require(Perm.programme_read), lang: Lang = "id"
) -> CoachReplyOut:
    """A short encouraging line for today, chosen from the plan and recent practice."""
    p = await plan_service.today_plan(db, acc.patient_id)
    actions = {i["action"] for i in p["items"]}
    since = datetime.now(UTC) - timedelta(days=14)
    starts = (
        (
            await db.execute(
                select(TrainingSession.started_at).where(
                    TrainingSession.patient_id == acc.patient_id, TrainingSession.started_at >= since
                )
            )
        )
        .scalars()
        .all()
    )
    days = sorted({(t + plan_service.WIB).date() for t in starts}, reverse=True)
    today = plan_service.wib_today()
    streak = 0
    for k in range(1, 15):
        if today - timedelta(days=k) in days:
            streak += 1
        else:
            break
    if "rest" in actions or "regress" in actions:
        kind, kw = "light", {}
    elif "progress" in actions:
        kind, kw = "progress", {}
    elif streak >= 2:
        kind, kw = "streak", {"days": streak}
    elif days and (today - days[0]).days >= 3:
        kind, kw = "comeback", {}
    else:
        kind, kw = "start", {}
    draft = templates.motivation(kind, lang, **kw)
    if not await _ai_allowed(db, acc.patient_id):
        return _out(coach.Reply(draft, "template"))
    r = await coach.word_facts(
        db,
        "motivation",
        {"kind": kind, **kw},
        draft,
        lang,
        user_id=acc.user.id,
        patient_id=acc.patient_id,
        words=30,
        task="One or two encouraging sentences.",
    )
    return _out(r)


class UsageRow(BaseModel):
    day: date
    purpose: str
    route: str
    model: str | None
    calls: int
    input_tokens: int
    output_tokens: int
    cost_usd: float


@router.get("/admin/llm-usage", response_model=list[UsageRow])
async def llm_usage(admin: AdminUser, db: SessionDep, days: int = Query(14, ge=1, le=90)) -> list[UsageRow]:
    """Coach requests by day, purpose and route, with tokens and cost (no question or answer text is stored)."""
    since = datetime.now(UTC) - timedelta(days=days)
    day = func.date(LlmCall.created_at)
    rows = (
        await db.execute(
            select(
                day,
                LlmCall.purpose,
                LlmCall.route,
                LlmCall.model,
                func.count(),
                func.sum(LlmCall.input_tokens),
                func.sum(LlmCall.output_tokens),
                func.sum(LlmCall.cost_usd),
            )
            .where(LlmCall.created_at >= since)
            .group_by(day, LlmCall.purpose, LlmCall.route, LlmCall.model)
            .order_by(day.desc())
        )
    ).all()
    return [
        UsageRow(
            day=r[0],
            purpose=r[1],
            route=r[2],
            model=r[3],
            calls=r[4],
            input_tokens=int(r[5] or 0),
            output_tokens=int(r[6] or 0),
            cost_usd=round(float(r[7] or 0), 6),
        )
        for r in rows
    ]
