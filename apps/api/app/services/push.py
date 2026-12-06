"""Web Push (Block 14, ADR-0018): VAPID keys, subscriptions, and notifying everyone who should know about an alert.

Recipients of an alert: the patient, linked caregivers (only if the patient granted `caregiver_alerts`), and linked
therapists. Non-urgent alerts wait until the patient's quiet hours end; urgent ones go at once. The notification text
is generic ("A new notice in REGAIN") so nothing about health appears on a lock screen; details open in the app.
"""

from __future__ import annotations

import asyncio
import base64
import json
import uuid
from datetime import UTC, datetime

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Alert, AppSecret, CareLink, PatientProfile, PushSubscription
from app.models.enums import LinkRelation, LinkStatus, Severity
from app.services import alert_prefs

log = structlog.get_logger()

TEXT = {
    "id": {
        "title": "REGAIN",
        "body": "Ada pemberitahuan baru. Buka aplikasi untuk melihatnya.",
        "urgent": "Pemberitahuan penting. Buka aplikasi sekarang.",
    },
    "en": {
        "title": "REGAIN",
        "body": "There is a new notice. Open the app to see it.",
        "urgent": "Important notice. Open the app now.",
    },
}


async def vapid_keys(db: AsyncSession) -> tuple[str, str]:
    """(public key for the browser, private key PEM). From settings, else generated once and stored."""
    s = get_settings()
    if s.vapid_public_key and s.vapid_private_key:
        return s.vapid_public_key, s.vapid_private_key
    pub = await db.get(AppSecret, "vapid_public")
    prv = await db.get(AppSecret, "vapid_private")
    if pub and prv:
        return pub.value, prv.value
    from cryptography.hazmat.primitives import serialization
    from py_vapid import Vapid01

    v = Vapid01()
    v.generate_keys()
    raw = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    public = base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
    private = v.private_pem().decode()
    db.add_all([AppSecret(key="vapid_public", value=public), AppSecret(key="vapid_private", value=private)])
    await db.commit()
    return public, private


def _send(sub: PushSubscription, payload: dict, private_pem: str, contact: str) -> str | None:
    """Blocking send (run in a thread). → None on success, else an error code; "gone" means delete it."""
    from pywebpush import WebPushException, webpush

    try:
        webpush(
            subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
            data=json.dumps(payload),
            vapid_private_key=private_pem,
            vapid_claims={"sub": contact},
            ttl=12 * 3600,
        )
        return None
    except WebPushException as e:
        code = getattr(e.response, "status_code", None)
        return "gone" if code in (404, 410) else f"http_{code}"
    except Exception as e:  # network trouble: keep the subscription
        return type(e).__name__[:40]


async def recipients(db: AsyncSession, alert: Alert) -> list[uuid.UUID]:
    from app.core.deps import consent_granted

    users = [alert.patient_id]
    links = (
        await db.execute(
            select(CareLink.member_id, CareLink.relation).where(
                CareLink.patient_id == alert.patient_id, CareLink.status == LinkStatus.active
            )
        )
    ).all()
    caregivers_ok = await consent_granted(db, alert.patient_id, "caregiver_alerts")
    for member, rel in links:
        if rel == LinkRelation.therapist or caregivers_ok:
            users.append(member)
    return users


async def notify_alert(
    db: AsyncSession, alert_id: uuid.UUID, now: datetime | None = None, sender=_send
) -> dict:
    """Send the push notifications for one alert. → {"sent": n, "removed": n, "held_until": iso | None}."""
    now = now or datetime.now(UTC)
    alert = await db.get(Alert, alert_id)
    if alert is None:
        return {"sent": 0, "removed": 0, "held_until": None, "status": "missing"}
    prof = await db.get(PatientProfile, alert.patient_id)
    prefs = alert_prefs.prefs_of(prof.extra if prof else None)
    urgent = alert.severity == Severity.urgent
    if not urgent and alert_prefs.in_quiet_hours(now, prefs):
        return {
            "sent": 0,
            "removed": 0,
            "held_until": alert_prefs.quiet_ends_at(now, prefs).isoformat(),
            "status": "held",
        }
    subs = (
        (
            await db.execute(
                select(PushSubscription).where(PushSubscription.user_id.in_(await recipients(db, alert)))
            )
        )
        .scalars()
        .all()
    )
    if not subs:
        return {"sent": 0, "removed": 0, "held_until": None, "status": "no_subscribers"}
    _, private = await vapid_keys(db)
    contact = get_settings().vapid_contact
    sent = removed = 0
    for sub in subs:
        t = TEXT.get(sub.lang, TEXT["id"])
        payload = {
            "title": t["title"],
            "body": t["urgent"] if urgent else t["body"],
            "url": "/#/",
            "tag": f"alert-{alert.id}",
        }
        err = await asyncio.to_thread(sender, sub, payload, private, contact)
        if err == "gone":
            await db.delete(sub)
            removed += 1
        elif err:
            sub.last_error = err
        else:
            sub.last_sent_at, sub.last_error = now, None
            sent += 1
    await db.commit()
    log.info("push.alert", alert=str(alert_id), sent=sent, removed=removed)
    return {"sent": sent, "removed": removed, "held_until": None, "status": "done"}
