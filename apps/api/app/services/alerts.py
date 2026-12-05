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
    return res.scalar_one_or_none() is not None


async def for_symptom_check(
    db: AsyncSession, patient_id: uuid.UUID, sc_id: uuid.UUID, pain: int | None, red_flags: list[str]
) -> int:
    n = 0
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
