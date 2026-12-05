"""Idempotent offline sync (ADR-0009).

Rules
- Every record carries a device-generated UUID. Re-sending the same payload is a no-op ("unchanged").
- Sessions are last-writer-wins on `client_updated_at`: a newer copy updates the session and upserts its attempts and
  reps; an older or equal copy is ignored. Children are never deleted by sync (a partial upload cannot erase data).
- Therapist labels on reps are server-owned and never overwritten by a device.
- Calibrations, assessments and symptom checks are immutable events: insert once, then "unchanged".
- An id that already belongs to another patient (or an attempt that belongs to another session) is "rejected"
  with code `id_conflict`; one bad item never fails the batch (each item runs in its own savepoint).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import structlog
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Assessment, Calibration, ExerciseAttempt, Rep, SymptomCheck, TrainingSession
from app.schemas.training import AttemptIn, SessionIn, SyncIn, SyncItemResult, SyncOut
from app.services import alerts

log = structlog.get_logger()


class _Reject(Exception):
    def __init__(self, code: str) -> None:
        self.code = code


def _attempt_row(a: AttemptIn, session_id: uuid.UUID) -> dict:
    return dict(
        id=a.id,
        session_id=session_id,
        exercise_slug=a.exercise_slug,
        exercise_version=a.exercise_version,
        side=a.side,
        framing=a.framing,
        started_at=a.started_at,
        ended_at=a.ended_at,
        calibration_id=a.calibration_id,
        reps_completed=a.reps_completed,
        reps_partial=a.reps_partial,
        reps_aborted=a.reps_aborted,
        summary=a.summary,
        trace=a.trace.model_dump(mode="json") if a.trace else None,
    )


def _upsert(model, mutable: tuple[str, ...], parent_col: str, keep_if_null: tuple[str, ...] = ()):
    """INSERT … ON CONFLICT (id) DO UPDATE, executed with a list of rows (executemany / insertmanyvalues), so the
    statement is compiled once and cached however many rows a session has. The WHERE keeps a child from moving to
    another parent: a conflicting id owned elsewhere returns no row, which the caller turns into `id_conflict`."""
    stmt = pg_insert(model)
    return stmt.on_conflict_do_update(
        index_elements=["id"],
        set_={
            **{k: stmt.excluded[k] for k in mutable},
            # A newer copy without a trace keeps the stored one (sync never deletes data).
            **{k: func.coalesce(stmt.excluded[k], getattr(model, k)) for k in keep_if_null},
        },
        where=getattr(model, parent_col) == getattr(stmt.excluded, parent_col),
    ).returning(model.id)


ATTEMPT_MUTABLE = (
    "exercise_slug",
    "exercise_version",
    "side",
    "framing",
    "started_at",
    "ended_at",
    "calibration_id",
    "reps_completed",
    "reps_partial",
    "reps_aborted",
    "summary",
)
REP_MUTABLE = (
    "idx",
    "outcome",
    "started_ms",
    "ended_ms",
    "peak",
    "features",
    "quality_flags",
    "personal_score",
    "abstained",
)  # never label / labelled_by / labelled_at: therapist-owned
_ATTEMPTS = _upsert(ExerciseAttempt, ATTEMPT_MUTABLE, "session_id", keep_if_null=("trace",))
_REPS = _upsert(Rep, REP_MUTABLE, "attempt_id")


async def _upsert_children(db: AsyncSession, s: SessionIn) -> None:
    if not s.attempts:
        return
    rows = [_attempt_row(a, s.id) for a in s.attempts]
    if len((await db.execute(_ATTEMPTS, rows)).scalars().all()) != len(rows):
        raise _Reject("id_conflict")
    reps = [
        dict(
            id=r.id,
            attempt_id=a.id,
            idx=r.idx,
            outcome=r.outcome,
            started_ms=r.started_ms,
            ended_ms=r.ended_ms,
            peak=r.peak,
            features=r.features,
            quality_flags=list(r.quality_flags),
            personal_score=r.personal_score,
            abstained=r.abstained,
        )
        for a in s.attempts
        for r in a.reps
    ]
    if reps and len((await db.execute(_REPS, reps)).scalars().all()) != len(reps):
        raise _Reject("id_conflict")


async def _sync_session(db: AsyncSession, patient_id: uuid.UUID, actor_id: uuid.UUID, s: SessionIn) -> str:
    values = dict(
        id=s.id,
        patient_id=patient_id,
        recorded_by=actor_id,
        started_at=s.started_at,
        ended_at=s.ended_at,
        programme_version=s.programme_version,
        device=s.device.model_dump(exclude_none=True),
        model_versions=s.model_versions,
        client_updated_at=s.client_updated_at,
    )
    created = (
        await db.execute(
            pg_insert(TrainingSession)
            .values(values)
            .on_conflict_do_nothing(index_elements=["id"])
            .returning(TrainingSession.id)
        )
    ).scalar_one_or_none()
    if created is not None:
        await _upsert_children(db, s)
        return "created"
    existing = (
        await db.execute(select(TrainingSession).where(TrainingSession.id == s.id).with_for_update())
    ).scalar_one()
    if existing.patient_id != patient_id:
        raise _Reject("id_conflict")
    if s.client_updated_at <= existing.client_updated_at:
        return "unchanged"
    for k in ("started_at", "ended_at", "programme_version", "device", "model_versions", "client_updated_at"):
        setattr(existing, k, values[k])
    await db.flush()
    await _upsert_children(db, s)
    return "updated"


async def _insert_event(db: AsyncSession, model, row: dict, patient_id: uuid.UUID) -> str:
    created = (
        await db.execute(
            pg_insert(model).values(row).on_conflict_do_nothing(index_elements=["id"]).returning(model.id)
        )
    ).scalar_one_or_none()
    if created is not None:
        return "created"
    owner = (await db.execute(select(model.patient_id).where(model.id == row["id"]))).scalar_one()
    if owner != patient_id:
        raise _Reject("id_conflict")
    return "unchanged"


async def run(db: AsyncSession, patient_id: uuid.UUID, actor_id: uuid.UUID, body: SyncIn) -> SyncOut:
    results: list[SyncItemResult] = []
    alerts_created = 0

    async def item(kind: str, iid: uuid.UUID, fn) -> str:
        nonlocal alerts_created
        try:
            async with db.begin_nested():
                status, n_alerts = await fn()
            alerts_created += n_alerts
            results.append(SyncItemResult(kind=kind, id=iid, status=status))
            return status
        except _Reject as r:
            results.append(SyncItemResult(kind=kind, id=iid, status="rejected", code=r.code))
        except IntegrityError as e:
            log.info("sync.item_integrity", kind=kind, id=str(iid), err=str(e.orig)[:200])
            results.append(SyncItemResult(kind=kind, id=iid, status="rejected", code="invalid_item"))
        return "rejected"

    # Calibrations first: attempts may reference them.
    for c in body.calibrations:

        async def do_cal(c=c):
            row = dict(
                id=c.id,
                patient_id=patient_id,
                exercise_slug=c.exercise_slug,
                side=c.side,
                kind=c.kind,
                framing=c.framing,
                values=c.values,
                recorded_at=c.recorded_at,
                recorded_by=actor_id,
            )
            return await _insert_event(db, Calibration, row, patient_id), 0

        await item("calibration", c.id, do_cal)

    for s in body.sessions:

        async def do_sess(s=s):
            return await _sync_session(db, patient_id, actor_id, s), 0

        await item("session", s.id, do_sess)

    for a in body.assessments:

        async def do_ass(a=a):
            row = dict(
                id=a.id,
                patient_id=patient_id,
                kind=a.kind,
                data=a.data,
                summary_score=a.summary_score,
                recorded_at=a.recorded_at,
                recorded_by=actor_id,
            )
            st = await _insert_event(db, Assessment, row, patient_id)
            n = (
                await alerts.for_assessment(db, patient_id, a.id, a.kind.value, a.data)
                if st == "created"
                else 0
            )
            return st, n

        await item("assessment", a.id, do_ass)

    for sc in body.symptom_checks:

        async def do_sc(sc=sc):
            row = dict(
                id=sc.id,
                patient_id=patient_id,
                context=sc.context,
                pain=sc.pain,
                fatigue=sc.fatigue,
                mood=sc.mood,
                red_flags=list(sc.red_flags),
                note=sc.note,
                session_id=sc.session_id,
                recorded_at=sc.recorded_at,
                recorded_by=actor_id,
            )
            st = await _insert_event(db, SymptomCheck, row, patient_id)
            n = (
                await alerts.for_symptom_check(
                    db, patient_id, sc.id, sc.pain, list(sc.red_flags), mood=sc.mood, context=sc.context
                )
                if st == "created"
                else 0
            )
            return st, n

        await item("symptom_check", sc.id, do_sc)

    await db.commit()
    return SyncOut(results=results, server_time=datetime.now(UTC), alerts_created=alerts_created)
