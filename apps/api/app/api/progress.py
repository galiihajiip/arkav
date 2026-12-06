"""M8 (Block 14, ADR-0018): progress for every role, therapist notes, alert rules and quiet hours, Web Push
subscriptions, and report exports (bilingual PDF, documented CSV)."""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import date, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Query, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select

from app.config import get_settings
from app.core import ratelimit
from app.core.audit import record
from app.core.authz import Perm
from app.core.deps import Access, CurrentUser, SessionDep, check_access, require
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import (
    ClinicalNote,
    ExerciseAttempt,
    PatientProfile,
    PlanDecision,
    PushSubscription,
    Rep,
    Report,
    SymptomCheck,
    TrainingSession,
    User,
)
from app.models.enums import ReportStatus
from app.schemas.common import Strict
from app.services import alert_prefs, pdf, progress, push

router = APIRouter(prefix="/api/v1", tags=["progress"], responses=ERROR_RESPONSES)


# ---------- Progress ----------
class CalendarDay(BaseModel):
    day: date
    practised: bool
    reps: int
    sessions: int


class WeekOut(BaseModel):
    week_start: date
    practised_days: int
    planned_days: int
    adherence: float | None
    reps: int
    modules: dict[str, int]


class CompareOut(BaseModel):
    exercise_slug: str
    module: str
    first_reps: float | None
    last_reps: float | None
    first_rom: float | None
    last_rom: float | None
    same_period: bool


class AchievementOut(BaseModel):
    id: str
    earned: bool
    earned_on: date | None


class ProgressOut(BaseModel):
    today: date
    streak: int
    longest_streak: int
    total_reps: int
    active_days: int
    first_day: date | None
    calendar: list[CalendarDay]
    weeks: list[WeekOut]
    compare: list[CompareOut]
    achievements: list[AchievementOut]


@router.get("/patients/{patient_id}/progress", response_model=ProgressOut)
async def get_progress(db: SessionDep, acc: Access = require(Perm.recordings_read)) -> ProgressOut:
    """Streak, 35-day adherence calendar, 8 weeks per module, first week vs this week, effort achievements."""
    return ProgressOut(**await progress.load(db, acc.patient_id))


# ---------- Therapist notes ----------
class NoteIn(Strict):
    body: str = Field(min_length=1, max_length=2000)


class NoteOut(BaseModel):
    id: uuid.UUID
    body: str
    author_id: uuid.UUID | None
    author_name: str | None
    created_at: Any


@router.get("/patients/{patient_id}/notes", response_model=list[NoteOut])
async def list_notes(db: SessionDep, acc: Access = require(Perm.notes_read)) -> list[NoteOut]:
    rows = (
        await db.execute(
            select(ClinicalNote, User.display_name)
            .outerjoin(User, User.id == ClinicalNote.author_id)
            .where(ClinicalNote.patient_id == acc.patient_id)
            .order_by(ClinicalNote.created_at.desc())
            .limit(100)
        )
    ).all()
    return [
        NoteOut(id=n.id, body=n.body, author_id=n.author_id, author_name=name, created_at=n.created_at)
        for n, name in rows
    ]


@router.post("/patients/{patient_id}/notes", response_model=NoteOut, status_code=201)
async def add_note(
    body: NoteIn, request: Request, db: SessionDep, acc: Access = require(Perm.notes_write)
) -> NoteOut:
    n = ClinicalNote(patient_id=acc.patient_id, author_id=acc.user.id, body=body.body.strip())
    db.add(n)
    record(db, "note.create", actor=acc.user, patient_id=acc.patient_id, target_type="note", request=request)
    await db.commit()
    await db.refresh(n)
    return NoteOut(
        id=n.id,
        body=n.body,
        author_id=n.author_id,
        author_name=acc.user.display_name,
        created_at=n.created_at,
    )


# ---------- Alert rules and quiet hours ----------
class AlertPrefsIO(Strict):
    inactivity_days: int = Field(3, ge=1, le=14)
    drop_pct: int = Field(40, ge=20, le=80)
    quiet_start: str = Field("21:00", pattern=r"^([01]\d|2[0-3]):([0-5]\d)$")
    quiet_end: str = Field("07:00", pattern=r"^([01]\d|2[0-3]):([0-5]\d)$")


@router.get("/patients/{patient_id}/alert-prefs", response_model=AlertPrefsIO)
async def get_alert_prefs(db: SessionDep, acc: Access = require(Perm.alerts_read)) -> AlertPrefsIO:
    prof = await db.get(PatientProfile, acc.patient_id)
    return AlertPrefsIO(**alert_prefs.prefs_of(prof.extra if prof else None).as_dict())


@router.put("/patients/{patient_id}/alert-prefs", response_model=AlertPrefsIO)
async def put_alert_prefs(
    body: AlertPrefsIO, request: Request, db: SessionDep, acc: Access = require(Perm.profile_write)
) -> AlertPrefsIO:
    """Patient or therapist: days without practice before an alert, the drop that counts, and quiet hours (WIB)."""
    prof = await db.get(PatientProfile, acc.patient_id)
    if prof is None:
        raise AppError(404, ErrorCode.patient_not_found)
    prof.extra = {**(prof.extra or {}), "alert_prefs": body.model_dump()}
    record(
        db,
        "alert_prefs.update",
        actor=acc.user,
        patient_id=acc.patient_id,
        request=request,
        data=body.model_dump(),
    )
    await db.commit()
    return body


# ---------- Web Push ----------
class PushKeyOut(BaseModel):
    public_key: str


class PushSubIn(Strict):
    endpoint: str = Field(pattern=r"^https://", max_length=1000)
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)
    lang: Literal["id", "en"] = "id"


@router.get("/push/key", response_model=PushKeyOut)
async def push_key(user: CurrentUser, db: SessionDep) -> PushKeyOut:
    return PushKeyOut(public_key=(await push.vapid_keys(db))[0])


@router.post("/push/subscriptions", status_code=204)
async def push_subscribe(body: PushSubIn, user: CurrentUser, db: SessionDep) -> Response:
    """Register this browser for notifications (one row per endpoint; a new owner replaces the old one)."""
    existing = (
        await db.execute(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    ).scalar_one_or_none()
    if existing:
        existing.user_id, existing.p256dh, existing.auth, existing.lang, existing.last_error = (
            user.id,
            body.p256dh,
            body.auth,
            body.lang,
            None,
        )
    else:
        db.add(
            PushSubscription(
                user_id=user.id, endpoint=body.endpoint, p256dh=body.p256dh, auth=body.auth, lang=body.lang
            )
        )
    await db.commit()
    return Response(status_code=204)


@router.delete("/push/subscriptions", status_code=204)
async def push_unsubscribe(
    user: CurrentUser, db: SessionDep, endpoint: str = Query(max_length=1000)
) -> Response:
    await db.execute(
        delete(PushSubscription).where(
            PushSubscription.endpoint == endpoint, PushSubscription.user_id == user.id
        )
    )
    await db.commit()
    return Response(status_code=204)


# ---------- Exports ----------
@router.get("/reports/{report_id}/pdf", responses={200: {"content": {"application/pdf": {}}}})
async def report_pdf(
    report_id: uuid.UUID,
    request: Request,
    user: CurrentUser,
    db: SessionDep,
    lang: Literal["id", "en"] = "id",
) -> Response:
    """The report as a bilingual, clinical-style PDF (with versions and a "not a diagnosis" statement)."""
    rep = await db.get(Report, report_id)
    if rep is None:
        raise AppError(404, ErrorCode.not_found)
    try:
        acc = await check_access(db, user, rep.patient_id, Perm.reports_read)
    except AppError:
        raise AppError(404, ErrorCode.not_found) from None
    if rep.status != ReportStatus.ready or not rep.data:
        raise AppError(409, ErrorCode.report_not_ready)
    patient = await db.get(User, rep.patient_id)
    plan = (
        (
            await db.execute(
                select(PlanDecision)
                .where(
                    PlanDecision.patient_id == rep.patient_id,
                    PlanDecision.day >= rep.period_start,
                    PlanDecision.day <= rep.period_end,
                    PlanDecision.action != "hold",
                )
                .order_by(PlanDecision.day)
            )
        )
        .scalars()
        .all()
    )
    lo = rep.period_start - timedelta(days=1)
    mv = (
        (
            await db.execute(
                select(TrainingSession.model_versions).where(
                    TrainingSession.patient_id == rep.patient_id, TrainingSession.started_at >= lo
                )
            )
        )
        .scalars()
        .all()
    )
    versions = sorted(
        {f"{k}={v}" for d in mv if isinstance(d, dict) for k, v in d.items() if isinstance(v, str | int)}
    )
    data = pdf.build_pdf(
        rep.data,
        patient_name=patient.display_name if patient else "-",
        lang=lang,
        plan=[
            {
                "day": p.day.isoformat(),
                "exercise_slug": p.exercise_slug,
                "action": p.action,
                "rule": p.rule,
                "dose": p.dose,
            }
            for p in plan
        ],
        versions=versions[:40],
    )
    if acc.is_member:
        record(
            db,
            "report.pdf",
            actor=user,
            patient_id=rep.patient_id,
            target_type="report",
            target_id=rep.id,
            request=request,
        )
        await db.commit()
    fn = f"regain-report-{rep.period_start}-{rep.period_end}-{lang}.pdf"
    return Response(
        data, media_type="application/pdf", headers={"content-disposition": f'attachment; filename="{fn}"'}
    )


CSV_COLUMNS = {
    "sessions": [
        "session_id",
        "started_at",
        "ended_at",
        "exercise_slug",
        "exercise_version",
        "side",
        "framing",
        "reps_completed",
        "reps_partial",
        "reps_aborted",
        "rom_mean",
        "model_versions",
    ],
    "reps": [
        "session_id",
        "attempt_id",
        "exercise_slug",
        "rep_idx",
        "outcome",
        "started_ms",
        "ended_ms",
        "peak",
        "personal_score",
        "abstained",
        "label",
        "features_json",
    ],
    "symptoms": ["recorded_at", "context", "pain", "fatigue", "mood", "red_flags", "note"],
}


@router.get("/patients/{patient_id}/export.csv", responses={200: {"content": {"text/csv": {}}}})
async def export_csv(
    request: Request,
    user: CurrentUser,
    db: SessionDep,
    patient_id: uuid.UUID,
    kind: Literal["sessions", "reps", "symptoms"] = "sessions",
) -> Response:
    """CSV exports for analysis (schema: docs/api/CSV_SCHEMA.md). UTF-8 with a header row; timestamps in UTC ISO-8601."""
    await ratelimit.hit(f"csv:user:{user.id}", get_settings().rl_csv_per_user, 3600)
    perm = Perm.symptoms_read if kind == "symptoms" else Perm.recordings_read
    acc = await check_access(db, user, patient_id, perm)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(CSV_COLUMNS[kind])
    if kind == "symptoms":
        for s in (
            await db.execute(
                select(SymptomCheck)
                .where(SymptomCheck.patient_id == patient_id)
                .order_by(SymptomCheck.recorded_at)
            )
        ).scalars():
            w.writerow(
                [
                    s.recorded_at.isoformat(),
                    s.context.value,
                    s.pain,
                    s.fatigue,
                    s.mood,
                    ";".join(s.red_flags or []),
                    s.note or "",
                ]
            )
    else:
        rows = (
            await db.execute(
                select(TrainingSession, ExerciseAttempt)
                .join(ExerciseAttempt, ExerciseAttempt.session_id == TrainingSession.id)
                .where(TrainingSession.patient_id == patient_id)
                .order_by(TrainingSession.started_at)
            )
        ).all()
        for s, a in rows:
            if kind == "sessions":
                w.writerow(
                    [
                        s.id,
                        s.started_at.isoformat(),
                        s.ended_at.isoformat() if s.ended_at else "",
                        a.exercise_slug,
                        a.exercise_version,
                        a.side.value,
                        a.framing or "",
                        a.reps_completed,
                        a.reps_partial,
                        a.reps_aborted,
                        (a.summary or {}).get("rom_mean", ""),
                        json.dumps(s.model_versions, sort_keys=True),
                    ]
                )
            else:
                for r in (
                    await db.execute(select(Rep).where(Rep.attempt_id == a.id).order_by(Rep.idx))
                ).scalars():
                    w.writerow(
                        [
                            s.id,
                            a.id,
                            a.exercise_slug,
                            r.idx,
                            r.outcome,
                            r.started_ms,
                            r.ended_ms,
                            r.peak,
                            r.personal_score,
                            r.abstained,
                            r.label.value if r.label else "",
                            json.dumps(r.features, sort_keys=True),
                        ]
                    )
    if acc.is_member:
        record(db, "export.csv", actor=user, patient_id=patient_id, request=request, data={"kind": kind})
        await db.commit()
    return Response(
        buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"content-disposition": f'attachment; filename="regain-{kind}.csv"'},
    )
