"""Today's adaptive plan (M7): load what the rules need, decide, and keep one decision per exercise per WIB day.

A decision is stored the first time the plan is asked for on a day and reused afterwards, so the dose does not shift
while the patient practises, and the therapist sees exactly what was suggested and why (`plan_decisions`).
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ExerciseAttempt, PlanDecision, Programme, Rep, SymptomCheck, TrainingSession
from app.services import adaptive
from app.services.catalog import bundled

WIB = timedelta(hours=7)
DEFAULT_ITEMS = [  # the app's default plan when no therapist has prescribed one yet
    {"exercise_slug": "open_hand", "level": 2, "sets": 2, "reps": 10, "days_per_week": 5},
    {"exercise_slug": "lift_wrist", "level": 2, "sets": 2, "reps": 10, "days_per_week": 5},
]


def wib_today(now: datetime | None = None) -> date:
    return ((now or datetime.now(UTC)) + WIB).date()


def _bounds(d: date) -> tuple[datetime, datetime]:
    lo = datetime(d.year, d.month, d.day, tzinfo=UTC) - WIB
    return lo, lo + timedelta(days=1)


def adapted_kinds() -> set[str]:
    """Only engine exercises (sets × repetitions) are adapted; games, speech, cognition etc. keep their own levels."""
    return {e["slug"] for e in bundled() if e.get("status") == "live" and not e.get("kind")}


async def _inputs(
    db: AsyncSession, patient_id: uuid.UUID, item: dict[str, Any], day: date
) -> adaptive.Inputs:
    slug = item["exercise_slug"]
    rx = adaptive.Dose(int(item.get("level", 2)), int(item.get("sets", 2)), int(item.get("reps", 10)))
    lo, _ = _bounds(day)
    since = lo - timedelta(days=14)
    # Practice per WIB day for this exercise (all attempts of a day together).
    rows = (
        await db.execute(
            select(
                TrainingSession.started_at,
                ExerciseAttempt.id,
                ExerciseAttempt.reps_completed,
                ExerciseAttempt.reps_partial,
            )
            .join(ExerciseAttempt, ExerciseAttempt.session_id == TrainingSession.id)
            .where(
                TrainingSession.patient_id == patient_id,
                ExerciseAttempt.exercise_slug == slug,
                TrainingSession.started_at >= since,
                TrainingSession.started_at < lo,
            )
        )
    ).all()
    per_day: dict[date, dict[str, Any]] = defaultdict(lambda: {"done": 0, "partial": 0, "attempts": []})
    for started, aid, done, partial in rows:
        d = (started + WIB).date()
        per_day[d]["done"] += done
        per_day[d]["partial"] += partial
        per_day[d]["attempts"].append(aid)
    # Personal-model quality per day: mean probability over the repetitions it scored (not the abstained ones).
    quality: dict[date, float] = {}
    for d, v in per_day.items():
        q = (
            await db.execute(
                select(func.avg(Rep.personal_score)).where(
                    Rep.attempt_id.in_(v["attempts"]),
                    Rep.personal_score.is_not(None),
                    Rep.abstained.is_(False),
                )
            )
        ).scalar()
        if q is not None:
            quality[d] = float(q)
    past = {
        p.day: p
        for p in (
            await db.execute(
                select(PlanDecision).where(
                    PlanDecision.patient_id == patient_id,
                    PlanDecision.exercise_slug == slug,
                    PlanDecision.day < day,
                    PlanDecision.day >= day - timedelta(days=14),
                )
            )
        ).scalars()
    }
    days = []
    for d in sorted(per_day, reverse=True):
        dose = past[d].dose if d in past else rx.as_dict()
        target = max(1, int(dose["sets"]) * int(dose["reps"])) if dose.get("sets") else 1
        v = per_day[d]
        days.append(adaptive.Day(d, target, v["done"], v["partial"], quality.get(d)))
    last = max(past.values(), key=lambda p: p.day) if past else None
    yesterday = (
        adaptive.Dose(int(last.dose["level"]), int(last.dose["sets"]), int(last.dose["reps"]))
        if last and last.dose.get("sets")
        else None
    )
    # Symptoms: today's check-ins and journal; post-session pain over the last two weeks.
    lo_t, hi_t = _bounds(day)
    syms = (
        (
            await db.execute(
                select(SymptomCheck)
                .where(SymptomCheck.patient_id == patient_id, SymptomCheck.recorded_at >= since)
                .order_by(SymptomCheck.recorded_at.desc())
            )
        )
        .scalars()
        .all()
    )
    today = [s for s in syms if lo_t <= s.recorded_at < hi_t]
    pain_today = next((s.pain for s in today if s.pain is not None), None)
    fatigue_today = next((s.fatigue for s in today if s.fatigue is not None), None)
    practised_7 = len({d for d in per_day if d >= day - timedelta(days=7)})
    return adaptive.Inputs(
        prescribed=rx,
        yesterday=yesterday,
        days=days,
        pain_today=pain_today,
        fatigue_today=fatigue_today,
        red_flag_today=any(s.red_flags for s in today),
        pain_recent=[s.pain for s in syms if s.context == "post_session" and s.pain is not None],
        planned_days_7=int(item.get("days_per_week", 5)),
        practised_days_7=practised_7,
    )


async def today_plan(db: AsyncSession, patient_id: uuid.UUID, day: date | None = None) -> dict[str, Any]:
    day = day or wib_today()
    prog = (
        await db.execute(
            select(Programme)
            .where(Programme.patient_id == patient_id)
            .order_by(Programme.version.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    items = prog.items if prog else DEFAULT_ITEMS
    adaptable = adapted_kinds()
    out = []
    for item in items:
        slug = item["exercise_slug"]
        rx = {
            "level": int(item.get("level", 2)),
            "sets": int(item.get("sets", 2)),
            "reps": int(item.get("reps", 10)),
        }
        if slug not in adaptable:
            out.append(
                {
                    "exercise_slug": slug,
                    "action": "hold",
                    "rule": "-",
                    "reason": "not_adapted",
                    "params": {},
                    "dose": rx,
                    "prescribed": rx,
                    "item": item,
                }
            )
            continue
        existing = (
            await db.execute(
                select(PlanDecision).where(
                    PlanDecision.patient_id == patient_id,
                    PlanDecision.day == day,
                    PlanDecision.exercise_slug == slug,
                )
            )
        ).scalar_one_or_none()
        if existing is None:
            dec = adaptive.decide(await _inputs(db, patient_id, item, day))
            await db.execute(
                pg_insert(PlanDecision)
                .values(
                    id=uuid.uuid4(),
                    patient_id=patient_id,
                    day=day,
                    exercise_slug=slug,
                    programme_version=prog.version if prog else None,
                    action=dec.action,
                    rule=dec.rule,
                    reason=dec.reason,
                    params=dec.params,
                    dose=dec.dose.as_dict(),
                    prescribed=rx,
                )
                .on_conflict_do_nothing(constraint="uq_plan_decisions_day")
            )
            await db.commit()
            existing = (
                await db.execute(
                    select(PlanDecision).where(
                        PlanDecision.patient_id == patient_id,
                        PlanDecision.day == day,
                        PlanDecision.exercise_slug == slug,
                    )
                )
            ).scalar_one()
        out.append(
            {
                "exercise_slug": slug,
                "action": existing.action,
                "rule": existing.rule,
                "reason": existing.reason,
                "params": existing.params,
                "dose": existing.dose,
                "prescribed": existing.prescribed,
                "item": item,
            }
        )
    return {"day": day.isoformat(), "programme_version": prog.version if prog else None, "items": out}


async def history(db: AsyncSession, patient_id: uuid.UUID, days: int = 14) -> list[PlanDecision]:
    since = wib_today() - timedelta(days=days)
    return list(
        (
            await db.execute(
                select(PlanDecision)
                .where(PlanDecision.patient_id == patient_id, PlanDecision.day >= since)
                .order_by(PlanDecision.day.desc(), PlanDecision.exercise_slug)
            )
        ).scalars()
    )
