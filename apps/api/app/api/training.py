"""Recorded practice: offline sync, sessions, rep labels, calibrations, assessments, symptoms, personal models."""

from __future__ import annotations

import base64
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Query, Request
from sqlalchemy import func, select, tuple_
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.core import ratelimit
from app.core.audit import record
from app.core.authz import Perm
from app.core.deps import Access, CurrentUser, SessionDep, check_access, consent_granted, require
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import (
    Assessment,
    Calibration,
    ExerciseAttempt,
    PersonalModel,
    Rep,
    SymptomCheck,
    TrainingSession,
)
from app.models.enums import AssessmentKind, Side
from app.schemas.training import (
    AssessmentOut,
    AttemptDetail,
    AttemptOut,
    CalibrationOut,
    LabelIn,
    PersonalModelIn,
    PersonalModelOut,
    RepOut,
    RepRow,
    SessionDetail,
    SessionOut,
    SessionPage,
    SymptomCheckIn,
    SymptomCheckOut,
    SyncIn,
    SyncOut,
    TraceOut,
)
from app.services import sync as sync_service
from app.services.queue import enqueue_soft

router = APIRouter(prefix="/api/v1", tags=["training"], responses=ERROR_RESPONSES)


@router.post("/patients/{patient_id}/sync", response_model=SyncOut)
async def sync(
    body: SyncIn, request: Request, db: SessionDep, acc: Access = require(Perm.recordings_write)
) -> SyncOut:
    """Upload records made on the device (possibly offline). Idempotent; safe to retry. See ADR-0009."""
    await ratelimit.hit(f"sync:user:{acc.user.id}", get_settings().rl_sync_per_user, 60)
    out = await sync_service.run(db, acc.patient_id, acc.user.id, body)
    changed = sum(r.status in ("created", "updated") for r in out.results)
    if changed:
        record(
            db,
            "recordings.sync",
            actor=acc.user,
            patient_id=acc.patient_id,
            request=request,
            data={"changed": changed, "rejected": sum(r.status == "rejected" for r in out.results)},
        )
        await db.commit()
        # Trend rules (performance drop) are best-effort; safety alerts were already created inline.
        await enqueue_soft("evaluate_patient", str(acc.patient_id))
    return out


@router.post("/patients/{patient_id}/symptoms", response_model=SyncOut)
async def add_symptom_check(
    body: SymptomCheckIn, db: SessionDep, acc: Access = require(Perm.symptoms_write)
) -> SyncOut:
    """Record a pain/fatigue/red-flag check (online shortcut for sync; needs the cloud_sync consent).

    Red flags and high pain create alerts immediately, inside this request."""
    await ratelimit.hit(f"sync:user:{acc.user.id}", get_settings().rl_sync_per_user, 60)
    if not await consent_granted(db, acc.patient_id, "cloud_sync"):
        raise AppError(
            403,
            ErrorCode.consent_required,
            [{"loc": ["consent"], "type": "consent_required", "msg": "cloud_sync"}],
        )
    return await sync_service.run(db, acc.patient_id, acc.user.id, SyncIn(symptom_checks=[body]))


def _cursor(started_at: datetime, sid: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(f"{started_at.isoformat()}|{sid}".encode()).decode()


def _uncursor(c: str) -> tuple[datetime, uuid.UUID]:
    try:
        ts, sid = base64.urlsafe_b64decode(c.encode()).decode().split("|")
        return datetime.fromisoformat(ts), uuid.UUID(sid)
    except Exception:
        raise AppError(
            422,
            ErrorCode.validation_error,
            [{"loc": ["query", "cursor"], "type": "cursor", "msg": "invalid cursor"}],
        ) from None


@router.get("/patients/{patient_id}/sessions", response_model=SessionPage)
async def list_sessions(
    request: Request,
    db: SessionDep,
    acc: Access = require(Perm.recordings_read),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = None,
    since: datetime | None = None,
) -> SessionPage:
    """Newest first, keyset-paginated."""
    q = select(TrainingSession).where(TrainingSession.patient_id == acc.patient_id)
    if since:
        q = q.where(TrainingSession.started_at >= since)
    if cursor:
        ts, sid = _uncursor(cursor)
        q = q.where(tuple_(TrainingSession.started_at, TrainingSession.id) < tuple_(ts, sid))
    rows = (
        (
            await db.execute(
                q.order_by(TrainingSession.started_at.desc(), TrainingSession.id.desc()).limit(limit + 1)
            )
        )
        .scalars()
        .all()
    )
    page, more = rows[:limit], len(rows) > limit
    agg: dict[uuid.UUID, tuple[int, list[str]]] = {}
    if page:
        for sid, reps, slugs in (
            await db.execute(
                select(
                    ExerciseAttempt.session_id,
                    func.sum(ExerciseAttempt.reps_completed),
                    func.array_agg(func.distinct(ExerciseAttempt.exercise_slug)),
                )
                .where(ExerciseAttempt.session_id.in_([s.id for s in page]))
                .group_by(ExerciseAttempt.session_id)
            )
        ).all():
            agg[sid] = (int(reps or 0), sorted(slugs))
    items = []
    for s in page:
        o = SessionOut.model_validate(s)
        o.reps_completed, o.exercises = agg.get(s.id, (0, []))
        items.append(o)
    if acc.is_member:
        record(db, "sessions.list", actor=acc.user, patient_id=acc.patient_id, request=request)
        await db.commit()
    return SessionPage(items=items, next_cursor=_cursor(page[-1].started_at, page[-1].id) if more else None)


@router.get("/sessions/{session_id}", response_model=SessionDetail)
async def get_session_detail(
    session_id: uuid.UUID, request: Request, user: CurrentUser, db: SessionDep
) -> SessionDetail:
    s = await db.get(TrainingSession, session_id)
    if s is None:
        raise AppError(404, ErrorCode.not_found)
    try:
        acc = await check_access(db, user, s.patient_id, Perm.recordings_read)
    except AppError:
        raise AppError(404, ErrorCode.not_found) from None
    attempts = (
        (
            await db.execute(
                select(ExerciseAttempt)
                .where(ExerciseAttempt.session_id == s.id)
                .order_by(ExerciseAttempt.started_at)
            )
        )
        .scalars()
        .all()
    )
    reps = (
        (await db.execute(select(Rep).where(Rep.attempt_id.in_([a.id for a in attempts])).order_by(Rep.idx)))
        .scalars()
        .all()
        if attempts
        else []
    )
    by_attempt: dict[uuid.UUID, list[RepOut]] = {}
    for r in reps:
        by_attempt.setdefault(r.attempt_id, []).append(RepOut.model_validate(r))
    traced = set(
        (
            await db.execute(
                select(ExerciseAttempt.id).where(
                    ExerciseAttempt.session_id == s.id, ExerciseAttempt.trace.is_not(None)
                )
            )
        ).scalars()
    )
    out = SessionDetail(
        **SessionOut.model_validate(s).model_dump(),
        attempts=[
            AttemptDetail(
                **AttemptOut.model_validate(a).model_dump(),
                reps=by_attempt.get(a.id, []),
                has_trace=a.id in traced,
            )
            for a in attempts
        ],
    )
    out.reps_completed = sum(a.reps_completed for a in attempts)
    out.exercises = sorted({a.exercise_slug for a in attempts})
    if acc.is_member:
        record(
            db,
            "session.read",
            actor=user,
            patient_id=s.patient_id,
            target_type="session",
            target_id=s.id,
            request=request,
        )
        await db.commit()
    return out


@router.get("/attempts/{attempt_id}/trace", response_model=TraceOut)
async def get_trace(attempt_id: uuid.UUID, user: CurrentUser, db: SessionDep) -> TraceOut:
    """Downsampled hand landmarks of one attempt, for the therapist's replay (recordings.read)."""
    row = (
        await db.execute(
            select(ExerciseAttempt.exercise_slug, ExerciseAttempt.trace, TrainingSession.patient_id)
            .join(TrainingSession, TrainingSession.id == ExerciseAttempt.session_id)
            .where(ExerciseAttempt.id == attempt_id)
        )
    ).first()
    if row is None or row.trace is None:
        raise AppError(404, ErrorCode.not_found)
    try:
        await check_access(db, user, row.patient_id, Perm.recordings_read)
    except AppError:
        raise AppError(404, ErrorCode.not_found) from None
    return TraceOut(attempt_id=attempt_id, exercise_slug=row.exercise_slug, **row.trace)


@router.put("/reps/{rep_id}/label", response_model=RepOut)
async def label_rep(
    rep_id: uuid.UUID, body: LabelIn, request: Request, user: CurrentUser, db: SessionDep
) -> RepOut:
    """Therapist labels a repetition (complete / incomplete / compensation) — training data for M11 models."""
    row = (
        await db.execute(
            select(Rep, TrainingSession.patient_id)
            .join(ExerciseAttempt, ExerciseAttempt.id == Rep.attempt_id)
            .join(TrainingSession, TrainingSession.id == ExerciseAttempt.session_id)
            .where(Rep.id == rep_id)
        )
    ).first()
    if row is None:
        raise AppError(404, ErrorCode.not_found)
    rep, patient_id = row
    try:
        await check_access(db, user, patient_id, Perm.reps_label)
    except AppError as e:
        if e.code == ErrorCode.patient_not_found:
            raise AppError(404, ErrorCode.not_found) from None
        raise
    rep.label = body.label
    rep.labelled_by = user.id if body.label else None
    rep.labelled_at = datetime.now(UTC) if body.label else None
    record(
        db,
        "rep.label",
        actor=user,
        patient_id=patient_id,
        target_type="rep",
        target_id=rep.id,
        request=request,
        data={"label": body.label.value if body.label else None},
    )
    await db.commit()
    await db.refresh(rep)
    return RepOut.model_validate(rep)


@router.get("/patients/{patient_id}/reps", response_model=list[RepRow])
async def list_reps(
    request: Request,
    db: SessionDep,
    acc: Access = require(Perm.recordings_read),
    exercise_slug: str | None = Query(None, pattern=r"^[a-z][a-z0-9_]{1,63}$"),
    side: Side | None = None,
    labelled: bool | None = Query(None, description="true: labelled only; false: unlabelled only"),
    abstained: bool | None = Query(None, description="true: reps the personal model declined to score"),
    limit: int = Query(200, ge=1, le=500),
) -> list[RepRow]:
    """Repetitions across sessions, newest first: the therapist's review queue (abstained=true&labelled=false), the
    labelled set a personal model is trained on, and the recent reps used to check for drift (M11, ADR-0016)."""
    q = (
        select(
            Rep,
            ExerciseAttempt.session_id,
            ExerciseAttempt.exercise_slug,
            ExerciseAttempt.side,
            TrainingSession.started_at,
            ExerciseAttempt.trace.is_not(None).label("has_trace"),
        )
        .join(ExerciseAttempt, ExerciseAttempt.id == Rep.attempt_id)
        .join(TrainingSession, TrainingSession.id == ExerciseAttempt.session_id)
        .where(TrainingSession.patient_id == acc.patient_id, Rep.outcome != "aborted")
    )
    if exercise_slug:
        q = q.where(ExerciseAttempt.exercise_slug == exercise_slug)
    if side:
        q = q.where(ExerciseAttempt.side == side)
    if labelled is not None:
        q = q.where(Rep.label.is_not(None) if labelled else Rep.label.is_(None))
    if abstained is not None:
        q = q.where(Rep.abstained.is_(abstained))
    rows = (
        await db.execute(q.order_by(TrainingSession.started_at.desc(), Rep.attempt_id, Rep.idx).limit(limit))
    ).all()
    out = [
        RepRow(
            **RepOut.model_validate(r.Rep).model_dump(),
            attempt_id=r.Rep.attempt_id,
            session_id=r.session_id,
            exercise_slug=r.exercise_slug,
            side=r.side,
            session_started_at=r.started_at,
            has_trace=bool(r.has_trace),
        )
        for r in rows
    ]
    if acc.is_member:
        record(db, "reps.list", actor=acc.user, patient_id=acc.patient_id, request=request)
        await db.commit()
    return out


@router.get("/patients/{patient_id}/calibrations", response_model=list[CalibrationOut])
async def latest_calibrations(
    db: SessionDep, acc: Access = require(Perm.recordings_read)
) -> list[CalibrationOut]:
    """Most recent calibration per (exercise, side, kind)."""
    rows = (
        await db.execute(
            select(Calibration)
            .where(Calibration.patient_id == acc.patient_id)
            .order_by(
                Calibration.exercise_slug, Calibration.side, Calibration.kind, Calibration.recorded_at.desc()
            )
            .ext(distinct_on(Calibration.exercise_slug, Calibration.side, Calibration.kind))
        )
    ).scalars()
    return [CalibrationOut.model_validate(c) for c in rows]


@router.get("/patients/{patient_id}/assessments", response_model=list[AssessmentOut])
async def list_assessments(
    db: SessionDep,
    acc: Access = require(Perm.recordings_read),
    kind: AssessmentKind | None = None,
    limit: int = Query(50, ge=1, le=200),
) -> list[AssessmentOut]:
    q = select(Assessment).where(Assessment.patient_id == acc.patient_id)
    if kind:
        q = q.where(Assessment.kind == kind)
    rows = (await db.execute(q.order_by(Assessment.recorded_at.desc()).limit(limit))).scalars()
    return [AssessmentOut.model_validate(a) for a in rows]


@router.get("/patients/{patient_id}/symptoms", response_model=list[SymptomCheckOut])
async def list_symptoms(
    db: SessionDep, acc: Access = require(Perm.symptoms_read), limit: int = Query(50, ge=1, le=200)
) -> list[SymptomCheckOut]:
    rows = (
        await db.execute(
            select(SymptomCheck)
            .where(SymptomCheck.patient_id == acc.patient_id)
            .order_by(SymptomCheck.recorded_at.desc())
            .limit(limit)
        )
    ).scalars()
    return [SymptomCheckOut.model_validate(s) for s in rows]


@router.get("/patients/{patient_id}/personal-models", response_model=list[PersonalModelOut])
async def latest_personal_models(
    db: SessionDep, acc: Access = require(Perm.models_read)
) -> list[PersonalModelOut]:
    """Latest model per (exercise, side): what the patient's device should load."""
    rows = (
        await db.execute(
            select(PersonalModel)
            .where(PersonalModel.patient_id == acc.patient_id)
            .order_by(PersonalModel.exercise_slug, PersonalModel.side, PersonalModel.version.desc())
            .ext(distinct_on(PersonalModel.exercise_slug, PersonalModel.side))
        )
    ).scalars()
    return [PersonalModelOut.model_validate(m) for m in rows]


@router.post("/patients/{patient_id}/personal-models", response_model=PersonalModelOut, status_code=201)
async def save_personal_model(
    body: PersonalModelIn, request: Request, db: SessionDep, acc: Access = require(Perm.models_write)
) -> PersonalModelOut:
    """Store a model trained on the device from therapist-labelled reps (new version per upload)."""
    for _ in range(3):
        nxt = (
            (
                await db.execute(
                    select(func.max(PersonalModel.version)).where(
                        PersonalModel.patient_id == acc.patient_id,
                        PersonalModel.exercise_slug == body.exercise_slug,
                        PersonalModel.side == body.side,
                    )
                )
            ).scalar()
            or 0
        ) + 1
        m = PersonalModel(
            patient_id=acc.patient_id,
            exercise_slug=body.exercise_slug,
            side=body.side,
            version=nxt,
            model=body.model,
            n_reps=body.n_reps,
            metrics=body.metrics,
            created_by=acc.user.id,
        )
        db.add(m)
        try:
            await db.flush()
        except IntegrityError:
            await db.rollback()
            await db.refresh(acc.user)
            continue
        record(
            db,
            "personal_model.save",
            actor=acc.user,
            patient_id=acc.patient_id,
            target_type="personal_model",
            target_id=m.id,
            request=request,
            data={"exercise": body.exercise_slug, "version": nxt},
        )
        await db.commit()
        return PersonalModelOut.model_validate(m)
    raise AppError(409, ErrorCode.conflict)
