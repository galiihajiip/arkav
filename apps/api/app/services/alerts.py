"""Alert rules. Safety-critical rules (red flags, BE-FAST, high pain) run inline in the request that records the data,
so they never depend on the worker being up; trend rules (inactivity, performance drop) run in the worker."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Alert
from app.models.enums import AlertKind, Severity

HIGH_PAIN = 7
LOW_MOOD = 1  # journal mood 0–4: 0 very low, 1 low
LOW_MOOD_DAYS = 3


async def create_alert(
    db: AsyncSession,
    patient_id: uuid.UUID,
    kind: AlertKind,
    severity: Severity,
    dedupe_key: str,
    data: dict[str, Any] | None = None,
) -> bool:
    res = await db.execute(
        pg_insert(Alert)
        .values(
            id=uuid.uuid4(),
            patient_id=patient_id,
            kind=kind,
            severity=severity,
            message_key=f"alerts.{kind.value}",
            data=data or {},
            dedupe_key=dedupe_key,
        )
        .on_conflict_do_nothing(index_elements=["dedupe_key"])
        .returning(Alert.id)
    )
    new_id = res.scalar_one_or_none()
    if new_id is not None:
        # Push notifications run in the worker a moment later (after this transaction has committed).
        from app.services.queue import enqueue

        await enqueue("notify_alert", str(new_id), job_id=f"notify:{new_id}", defer_s=3)
    return new_id is not None


async def for_symptom_check(
    db: AsyncSession,
    patient_id: uuid.UUID,
    sc_id: uuid.UUID,
    pain: int | None,
    red_flags: list[str],
    *,
    mood: int | None = None,
    context: str | None = None,
) -> int:
    n = 0
    if mood is not None and mood <= LOW_MOOD and context == "daily":
        n += await _low_mood(db, patient_id, sc_id)
    if red_flags:
        n += await create_alert(
            db,
            patient_id,
            AlertKind.red_flag,
            Severity.urgent,
            f"red_flag:{sc_id}",
            {"red_flags": red_flags, "symptom_check_id": str(sc_id)},
        )
    if pain is not None and pain >= HIGH_PAIN:
        n += await create_alert(
            db,
            patient_id,
            AlertKind.high_pain,
            Severity.warning,
            f"high_pain:{sc_id}",
            {"pain": pain, "symptom_check_id": str(sc_id)},
        )
    return n


async def _low_mood(db: AsyncSession, patient_id: uuid.UUID, sc_id: uuid.UUID) -> int:
    """Low mood on the last three daily journal entries (on different days): tell the family and therapist gently.
    Post-stroke depression is common and treatable; this is a nudge to talk, never a diagnosis."""
    from sqlalchemy import select

    from app.models import SymptomCheck

    await db.flush()
    rows = (
        await db.execute(
            select(SymptomCheck.mood, SymptomCheck.recorded_at)
            .where(
                SymptomCheck.patient_id == patient_id,
                SymptomCheck.context == "daily",
                SymptomCheck.mood.is_not(None),
            )
            .order_by(SymptomCheck.recorded_at.desc())
            .limit(10)
        )
    ).all()
    days: dict[str, int] = {}
    for m, at in rows:  # latest entry per day
        days.setdefault(at.date().isoformat(), m)
    last = list(days.items())[:LOW_MOOD_DAYS]
    if len(last) < LOW_MOOD_DAYS or any(m > LOW_MOOD for _, m in last):
        return 0
    return int(
        await create_alert(
            db,
            patient_id,
            AlertKind.low_mood,
            Severity.warning,
            f"low_mood:{patient_id}:{last[0][0]}",
            {"days": [d for d, _ in last], "symptom_check_id": str(sc_id)},
        )
    )


async def for_assessment(
    db: AsyncSession, patient_id: uuid.UUID, a_id: uuid.UUID, kind: str, data: dict[str, Any]
) -> int:
    positive = data.get("positive") if kind == "befast" else None
    if isinstance(positive, list) and positive:
        return int(
            await create_alert(
                db,
                patient_id,
                AlertKind.befast,
                Severity.urgent,
                f"befast:{a_id}",
                {"positive": [str(p)[:40] for p in positive][:10], "assessment_id": str(a_id)},
            )
        )
    if kind == "face" and data.get("level") == "much_different":
        # The face check never diagnoses; a large change from the person's own baseline is surfaced to the
        # care team as urgent, the same way a positive BE-FAST answer is, because facial droop is time-critical.
        drivers = data.get("drivers")
        return int(
            await create_alert(
                db,
                patient_id,
                AlertKind.face_change,
                Severity.urgent,
                f"face:{a_id}",
                {
                    "drivers": [str(d)[:40] for d in drivers][:5] if isinstance(drivers, list) else [],
                    "assessment_id": str(a_id),
                },
            )
        )
    return 0
