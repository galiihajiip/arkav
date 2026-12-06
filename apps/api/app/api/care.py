"""Alerts, progress reports (async via the worker), personal data export."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import undefer

from app.config import get_settings
from app.core import ratelimit
from app.core.audit import record
from app.core.authz import Perm
from app.core.deps import Access, CurrentUser, SessionDep, check_access, require
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import (
    Alert,
    Assessment,
    AuditLog,
    Calibration,
    CareLink,
    Consent,
    ExerciseAttempt,
    PatientProfile,
    PersonalModel,
    Programme,
    Rep,
    Report,
    SymptomCheck,
    TrainingSession,
    User,
)
from app.models.enums import ReportStatus
from app.schemas.care import AlertOut, ReportIn, ReportOut
from app.services import queue

router = APIRouter(prefix="/api/v1", tags=["care"], responses=ERROR_RESPONSES)


async def _owned(db: SessionDep, user, model, obj_id: uuid.UUID, perm: Perm):
    obj = await db.get(model, obj_id)
    if obj is None:
        raise AppError(404, ErrorCode.not_found)
    try:
        acc = await check_access(db, user, obj.patient_id, perm)
    except AppError as e:
        if e.code == ErrorCode.patient_not_found:
            raise AppError(404, ErrorCode.not_found) from None
        raise
    return obj, acc


@router.get("/patients/{patient_id}/alerts", response_model=list[AlertOut])
async def list_alerts(
    db: SessionDep,
    acc: Access = require(Perm.alerts_read),
    open_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
) -> list[AlertOut]:
    q = select(Alert).where(Alert.patient_id == acc.patient_id)
    if open_only:
        q = q.where(Alert.acknowledged_at.is_(None))
    rows = (await db.execute(q.order_by(Alert.created_at.desc()).limit(limit))).scalars()
    return [AlertOut.model_validate(a) for a in rows]


@router.post("/alerts/{alert_id}/ack", response_model=AlertOut)
async def ack_alert(alert_id: uuid.UUID, request: Request, user: CurrentUser, db: SessionDep) -> AlertOut:
    alert, acc = await _owned(db, user, Alert, alert_id, Perm.alerts_ack)
    if alert.acknowledged_at is None:
        alert.acknowledged_at, alert.acknowledged_by = datetime.now(UTC), user.id
        record(
            db,
            "alert.ack",
            actor=user,
            patient_id=alert.patient_id,
            target_type="alert",
            target_id=alert.id,
            request=request,
        )
        await db.commit()
    return AlertOut.model_validate(alert)


@router.post("/patients/{patient_id}/reports", response_model=ReportOut, status_code=202)
async def request_report(
    body: ReportIn, request: Request, db: SessionDep, acc: Access = require(Perm.reports_create)
) -> ReportOut:
    """Queue a progress report for a period; poll GET /reports/{id} until status is ready or failed."""
    await ratelimit.hit(f"report:user:{acc.user.id}", get_settings().rl_report_per_user, 3600)
    rep = Report(
        patient_id=acc.patient_id,
        period_start=body.period_start,
        period_end=body.period_end,
        requested_by=acc.user.id,
    )
    db.add(rep)
    record(db, "report.request", actor=acc.user, patient_id=acc.patient_id, request=request)
    await db.commit()
    if not await queue.enqueue("build_report", str(rep.id), job_id=f"report:{rep.id}"):
        rep.status, rep.error, rep.completed_at = ReportStatus.failed, "queue_unavailable", datetime.now(UTC)
        await db.commit()
        raise AppError(503, ErrorCode.queue_unavailable)
    return ReportOut.model_validate(rep)


@router.get("/reports/{report_id}", response_model=ReportOut)
async def get_report(report_id: uuid.UUID, user: CurrentUser, db: SessionDep) -> ReportOut:
    rep, _ = await _owned(db, user, Report, report_id, Perm.reports_read)
    return ReportOut.model_validate(rep)


@router.get("/patients/{patient_id}/reports", response_model=list[ReportOut])
async def list_reports(db: SessionDep, acc: Access = require(Perm.reports_read)) -> list[ReportOut]:
    rows = (
        await db.execute(
            select(Report)
            .where(Report.patient_id == acc.patient_id)
            .order_by(Report.created_at.desc())
            .limit(50)
        )
    ).scalars()
    return [ReportOut.model_validate(r) for r in rows]


def _rows(objs) -> list[dict[str, Any]]:
    out = []
    for o in objs:
        d = {c.key: getattr(o, c.key) for c in o.__table__.columns}
        d.pop("password_hash", None)
        d.pop("token_hash", None)
        d.pop("code_hash", None)
        out.append(d)
    return out


@router.get("/patients/{patient_id}/export")
async def export_data(request: Request, db: SessionDep, acc: Access = require(Perm.export)) -> dict[str, Any]:
    """Everything REGAIN stores about the patient, as JSON (right of access / portability, UU PDP)."""
    await ratelimit.hit(f"export:user:{acc.user.id}", get_settings().rl_export_per_user, 3600)
    pid = acc.patient_id
    sess = (
        (await db.execute(select(TrainingSession).where(TrainingSession.patient_id == pid))).scalars().all()
    )
    sids = [s.id for s in sess]
    atts = (
        (
            await db.execute(
                select(ExerciseAttempt)
                .options(undefer(ExerciseAttempt.trace))
                .where(ExerciseAttempt.session_id.in_(sids))
            )
        )
        .scalars()
        .all()
        if sids
        else []
    )
    reps = (
        (await db.execute(select(Rep).where(Rep.attempt_id.in_([a.id for a in atts])))).scalars().all()
        if atts
        else []
    )

    async def all_of(model):
        return _rows((await db.execute(select(model).where(model.patient_id == pid))).scalars().all())

    data = {
        "exported_at": datetime.now(UTC).isoformat(),
        "account": _rows([await db.get(User, pid)])[0],
        "profile": _rows([await db.get(PatientProfile, pid)])[0],
        "consents": await all_of(Consent),
        "care_links": await all_of(CareLink),
        "programmes": await all_of(Programme),
        "sessions": _rows(sess),
        "attempts": _rows(atts),
        "reps": _rows(reps),
        "calibrations": await all_of(Calibration),
        "assessments": await all_of(Assessment),
        "symptom_checks": await all_of(SymptomCheck),
        "personal_models": await all_of(PersonalModel),
        "alerts": await all_of(Alert),
        "reports": await all_of(Report),
        "access_log": _rows(
            (await db.execute(select(AuditLog).where(AuditLog.patient_id == pid))).scalars().all()
        ),
    }
    record(db, "data.export", actor=acc.user, patient_id=pid, request=request)
    await db.commit()
    from fastapi.encoders import jsonable_encoder

    return jsonable_encoder(data)
