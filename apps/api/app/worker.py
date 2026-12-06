"""Background worker (arq): progress reports, trend alerts, daily inactivity scan.

Safety alerts (red flags, BE-FAST, high pain) are NOT here: they are created inline by the API (app/services/alerts.py).
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta

import structlog
from arq import cron
from arq.connections import RedisSettings
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import distinct_on

from app import db as dbmod
from app.config import get_settings
from app.logging import configure
from app.models import Consent, ExerciseAttempt, PatientProfile, Report, TrainingSession, User
from app.models.enums import AlertKind, ConsentKind, ReportStatus, Role, Severity
from app.services import alert_prefs, alerts, reports

log = structlog.get_logger()


async def startup(ctx: dict) -> None:
    configure(get_settings().log_level)
    dbmod.engine()


async def shutdown(ctx: dict) -> None:
    await dbmod.dispose()


async def heartbeat(ctx: dict) -> str:
    return "ok"


async def build_report(ctx: dict, report_id: str) -> str:
    async for db in dbmod.get_session():
        rep = await db.get(Report, uuid.UUID(report_id))
        if rep is None:
            return "missing"
        try:
            rep.data = await reports.build(db, rep.patient_id, rep.period_start, rep.period_end)
            rep.status = ReportStatus.ready
        except Exception as e:  # visible failure: the client shows errors.report_failed
            log.exception("report.failed", report_id=report_id)
            await db.rollback()
            rep = await db.get(Report, uuid.UUID(report_id))
            assert rep is not None
            rep.status, rep.error = ReportStatus.failed, type(e).__name__[:200]
        rep.completed_at = datetime.now(UTC)
        await db.commit()
        return rep.status.value
    return "no-session"


async def evaluate_patient(ctx: dict, patient_id: str, today: str | None = None) -> int:
    """Performance-drop rule: mean completed reps per attempt over the last 3 sessions vs the 7 before.

    A drop of ≥ 40% (with ≥ 6 earlier sessions) raises one warning per ISO week. Explainable, conservative."""
    pid = uuid.UUID(patient_id)
    async for db in dbmod.get_session():
        rows = (
            await db.execute(
                select(TrainingSession.id, func.avg(ExerciseAttempt.reps_completed))
                .join(ExerciseAttempt, ExerciseAttempt.session_id == TrainingSession.id)
                .where(TrainingSession.patient_id == pid)
                .group_by(TrainingSession.id, TrainingSession.started_at)
                .order_by(TrainingSession.started_at.desc())
                .limit(10)
            )
        ).all()
        if len(rows) < 9:
            return 0
        recent = [float(r[1]) for r in rows[:3]]
        before = [float(r[1]) for r in rows[3:]]
        r_mean, b_mean = sum(recent) / len(recent), sum(before) / len(before)
        prof = await db.get(PatientProfile, pid)
        drop = alert_prefs.prefs_of(prof.extra if prof else None).drop_pct / 100
        if b_mean <= 0 or r_mean > (1 - drop) * b_mean:
            return 0
        d = date.fromisoformat(today) if today else datetime.now(UTC).date()
        week = f"{d.isocalendar().year}-W{d.isocalendar().week:02d}"
        n = int(
            await alerts.create_alert(
                db,
                pid,
                AlertKind.performance_drop,
                Severity.warning,
                f"performance_drop:{pid}:{week}",
                {"recent_mean_reps": round(r_mean, 1), "before_mean_reps": round(b_mean, 1)},
            )
        )
        await db.commit()
        return n
    return 0


async def inactivity_scan(ctx: dict, today: str | None = None) -> int:
    """Daily: patients who consented to cloud sync and have not practised for N days get one info alert per day."""
    d = date.fromisoformat(today) if today else datetime.now(UTC).date()
    created = 0
    async for db in dbmod.get_session():
        latest_consent = (
            select(Consent.patient_id, Consent.granted)
            .where(Consent.kind == ConsentKind.cloud_sync)
            .order_by(Consent.patient_id, Consent.created_at.desc(), Consent.id.desc())
            .ext(distinct_on(Consent.patient_id))
            .subquery()
        )
        last = (
            select(TrainingSession.patient_id, func.max(TrainingSession.started_at).label("last"))
            .group_by(TrainingSession.patient_id)
            .subquery()
        )
        rows = (
            await db.execute(
                select(User.id, last.c.last)
                .join(latest_consent, latest_consent.c.patient_id == User.id)
                .outerjoin(last, last.c.patient_id == User.id)
                .where(
                    User.role == Role.patient, latest_consent.c.granted.is_(True), User.disabled_at.is_(None)
                )
            )
        ).all()
        for pid, last_at in rows:
            prof = await db.get(PatientProfile, pid)
            days = alert_prefs.prefs_of(prof.extra if prof else None).inactivity_days
            if last_at is not None and last_at >= datetime.combine(d, datetime.min.time(), UTC) - timedelta(
                days=days
            ):
                continue
            created += await alerts.create_alert(
                db,
                pid,
                AlertKind.inactivity,
                Severity.info,
                f"inactivity:{pid}:{d.isoformat()}",
                {"days": days, "last_session_at": last_at.isoformat() if last_at else None},
            )
        await db.commit()
    log.info("inactivity_scan.done", created=created)
    return created


async def notify_alert(ctx: dict, alert_id: str) -> str:
    """Web Push for one alert; held during the patient's quiet hours and re-queued for when they end."""
    from app.services import push
    from app.services.queue import enqueue

    async for db in dbmod.get_session():
        r = await push.notify_alert(db, uuid.UUID(alert_id))
        if r["status"] == "held":
            await enqueue(
                "notify_alert",
                alert_id,
                job_id=f"notify:{alert_id}:held",
                at=datetime.fromisoformat(r["held_until"]),
            )
        return r["status"]
    return "no-session"


class WorkerSettings:
    functions = [heartbeat, build_report, evaluate_patient, inactivity_scan, notify_alert]
    cron_jobs = [cron(inactivity_scan, hour={2}, minute={0})]  # 09:00 WIB
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().redis_url)
    max_jobs = 10
    job_timeout = 120
