"""Progress report aggregation (pure SQL + Python; the LLM narrative is added in Block 13, template text here)."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Alert, ExerciseAttempt, Programme, Rep, SymptomCheck, TrainingSession

WIB = timedelta(
    hours=7
)  # days are counted in Indonesian Western time (most users); good enough for adherence


def _bounds(start: date, end: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(start, time.min, UTC) - WIB,
        datetime.combine(end + timedelta(days=1), time.min, UTC) - WIB,
    )


async def build(db: AsyncSession, patient_id: uuid.UUID, start: date, end: date) -> dict[str, Any]:
    lo, hi = _bounds(start, end)
    sessions = (
        await db.execute(
            select(TrainingSession.id, TrainingSession.started_at).where(
                TrainingSession.patient_id == patient_id,
                TrainingSession.started_at >= lo,
                TrainingSession.started_at < hi,
            )
        )
    ).all()
    sids = [s.id for s in sessions]
    active_days = sorted({(s.started_at + WIB).date().isoformat() for s in sessions})
    per_ex: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"attempts": 0, "reps": 0, "partial": 0, "aborted": 0}
    )
    labels: dict[str, int] = defaultdict(int)
    peaks: dict[str, list[float]] = defaultdict(list)
    if sids:
        for a in (
            await db.execute(select(ExerciseAttempt).where(ExerciseAttempt.session_id.in_(sids)))
        ).scalars():
            e = per_ex[a.exercise_slug]
            e["attempts"] += 1
            e["reps"] += a.reps_completed
            e["partial"] += a.reps_partial
            e["aborted"] += a.reps_aborted
        for slug, outcome, peak, label in (
            await db.execute(
                select(ExerciseAttempt.exercise_slug, Rep.outcome, Rep.peak, Rep.label)
                .join(Rep, Rep.attempt_id == ExerciseAttempt.id)
                .where(ExerciseAttempt.session_id.in_(sids))
            )
        ).all():
            if outcome == "rep" and peak is not None:
                peaks[slug].append(float(peak))
            if label is not None:
                labels[label.value] += 1
    for slug, vals in peaks.items():
        per_ex[slug]["mean_peak"] = round(sum(vals) / len(vals), 3)
    sym = (
        await db.execute(
            select(func.avg(SymptomCheck.pain), func.avg(SymptomCheck.fatigue), func.count()).where(
                SymptomCheck.patient_id == patient_id,
                SymptomCheck.recorded_at >= lo,
                SymptomCheck.recorded_at < hi,
            )
        )
    ).one()
    alert_rows = (
        await db.execute(
            select(Alert.kind, func.count())
            .where(Alert.patient_id == patient_id, Alert.created_at >= lo, Alert.created_at < hi)
            .group_by(Alert.kind)
        )
    ).all()
    prog = (
        await db.execute(
            select(Programme)
            .where(Programme.patient_id == patient_id)
            .order_by(Programme.version.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    days = (end - start).days + 1
    planned_days = None
    if prog:
        per_week = max(int(i.get("days_per_week", 5)) for i in prog.items)
        planned_days = round(per_week * days / 7)
    adherence = round(min(1.0, len(active_days) / planned_days), 3) if planned_days else None
    total_reps = sum(e["reps"] for e in per_ex.values())
    return {
        "period": {"start": start.isoformat(), "end": end.isoformat(), "days": days},
        "sessions": len(sessions),
        "active_days": active_days,
        "planned_days": planned_days,
        "adherence": adherence,
        "total_reps": total_reps,
        "exercises": dict(per_ex),
        "labels": dict(labels),
        "symptoms": {
            "checks": sym[2],
            "mean_pain": round(float(sym[0]), 1) if sym[0] is not None else None,
            "mean_fatigue": round(float(sym[1]), 1) if sym[1] is not None else None,
        },
        "alerts": {k.value: n for k, n in alert_rows},
        # Template narrative (i18n key + params); Block 13 adds the optional LLM summary behind consent ai_summary.
        "summary": {
            "key": "report.summary",
            "params": {"sessions": len(sessions), "days": len(active_days), "reps": total_reps},
        },
        "disclaimer_key": "report.not_diagnosis",
        "generated_at": datetime.now(UTC).isoformat(),
    }
