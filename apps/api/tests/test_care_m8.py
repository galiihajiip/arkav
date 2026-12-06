"""M8 (Block 14): progress, notes, alert rules + quiet hours, Web Push, triage, PDF and CSV exports."""

import csv
import io
import uuid
from datetime import UTC, datetime, timedelta

from pypdf import PdfReader
from sqlalchemy import select

from app.models import Alert, PushSubscription
from app.models.enums import AlertKind, Severity
from app.services import alert_prefs, alerts, push
from tests import factories as f
from tests.conftest import consent, link, make_actor


async def _sync(client, p, body):
    r = await client.post(f"/api/v1/patients/{p.id}/sync", headers=p.h, json=body)
    assert r.status_code == 200, r.text


async def test_progress_streak_calendar_and_achievements(client):
    p = await make_actor(client, "patient")
    await consent(client, p)
    now = datetime.now(UTC)
    for k in (0, 1, 2):
        s = f.session(n_reps=2, started=now - timedelta(days=k, hours=1))
        s["attempts"][0]["reps_completed"] = 40
        await _sync(client, p, {"sessions": [s]})
    g = (await client.get(f"/api/v1/patients/{p.id}/progress", headers=p.h)).json()
    assert g["streak"] >= 2 and g["total_reps"] == 120 and len(g["calendar"]) == 35 and len(g["weeks"]) == 8
    earned = {a["id"] for a in g["achievements"] if a["earned"]}
    assert {"first_session", "reps_100"} <= earned
    stranger = await make_actor(client, "caregiver")
    assert (await client.get(f"/api/v1/patients/{p.id}/progress", headers=stranger.h)).status_code == 404


async def test_notes_therapist_writes_patient_reads_caregiver_cannot(client):
    p = await make_actor(client, "patient")
    th = await make_actor(client, "therapist", verified=True)
    cg = await make_actor(client, "caregiver")
    await link(client, p, th, "therapist")
    await link(client, p, cg, "caregiver")
    url = f"/api/v1/patients/{p.id}/notes"
    r = await client.post(url, headers=th.h, json={"body": "Bahu kanan nyeri ringan; kurangi elevasi."})
    assert r.status_code == 201 and r.json()["author_name"]
    assert [n["body"] for n in (await client.get(url, headers=p.h)).json()] == [
        "Bahu kanan nyeri ringan; kurangi elevasi."
    ]
    assert (await client.get(url, headers=cg.h)).status_code == 403
    assert (await client.post(url, headers=p.h, json={"body": "x"})).status_code == 403


async def test_alert_prefs_drive_the_inactivity_rule(client, dbs):
    from app.worker import inactivity_scan

    p = await make_actor(client, "patient")
    await consent(client, p)
    url = f"/api/v1/patients/{p.id}/alert-prefs"
    assert (await client.get(url, headers=p.h)).json()["inactivity_days"] == 3
    assert (
        await client.put(
            url,
            headers=p.h,
            json={"inactivity_days": 7, "drop_pct": 30, "quiet_start": "22:00", "quiet_end": "06:00"},
        )
    ).status_code == 200
    assert (await client.put(url, headers=p.h, json={"inactivity_days": 30})).status_code == 422
    s = f.session(n_reps=1, started=datetime.now(UTC) - timedelta(days=4))
    await _sync(client, p, {"sessions": [s]})
    await inactivity_scan({})
    kinds = [a["kind"] for a in (await client.get(f"/api/v1/patients/{p.id}/alerts", headers=p.h)).json()]
    assert "inactivity" not in kinds  # 4 days < the patient's 7


def test_quiet_hours():
    p = alert_prefs.AlertPrefs(quiet_start="21:00", quiet_end="07:00")
    at = lambda h: datetime(2026, 12, 6, h, 0, tzinfo=UTC) - timedelta(hours=7)  # noqa: E731  (h is WIB)
    assert alert_prefs.in_quiet_hours(at(22), p) and alert_prefs.in_quiet_hours(at(3), p)
    assert not alert_prefs.in_quiet_hours(at(8), p) and not alert_prefs.in_quiet_hours(at(20), p)
    assert alert_prefs.quiet_ends_at(at(22), p) == at(7) + timedelta(days=1)
    assert not alert_prefs.in_quiet_hours(
        at(22), alert_prefs.AlertPrefs(quiet_start="07:00", quiet_end="07:00")
    )
    assert (
        alert_prefs.prefs_of({"alert_prefs": {"inactivity_days": 99, "quiet_start": "bad"}}).inactivity_days
        == 14
    )


async def test_push_key_subscriptions_recipients_quiet_hours(client, dbs):
    p = await make_actor(client, "patient")
    th = await make_actor(client, "therapist", verified=True)
    cg = await make_actor(client, "caregiver")
    await link(client, p, th, "therapist")
    await link(client, p, cg, "caregiver")
    k1 = (await client.get("/api/v1/push/key", headers=p.h)).json()["public_key"]
    assert len(k1) > 80 and (await client.get("/api/v1/push/key", headers=th.h)).json()["public_key"] == k1
    for who in (p, th, cg):
        r = await client.post(
            "/api/v1/push/subscriptions",
            headers=who.h,
            json={
                "endpoint": f"https://push.example.com/{who.id}",
                "p256dh": "BPx",
                "auth": "a1",
                "lang": "id",
            },
        )
        assert r.status_code == 204
    assert (
        await client.post(
            "/api/v1/push/subscriptions",
            headers=p.h,
            json={"endpoint": "http://insecure.example.com/x", "p256dh": "B", "auth": "a"},
        )
    ).status_code == 422
    await alerts.create_alert(dbs, p.id, AlertKind.inactivity, Severity.info, f"t:{uuid.uuid4()}")
    await dbs.commit()
    alert = (await dbs.execute(select(Alert).where(Alert.patient_id == p.id))).scalars().first()
    sent: list[str] = []

    def fake(sub, payload, key, contact):
        sent.append(sub.endpoint)
        assert "nyeri" not in payload["body"].lower()  # nothing about health on a lock screen
        return "gone" if sub.endpoint.endswith(str(th.id)) else None

    noon = datetime(2026, 12, 6, 5, 0, tzinfo=UTC)  # 12:00 WIB
    r = await push.notify_alert(dbs, alert.id, now=noon, sender=fake)
    # Caregiver only with the patient's caregiver_alerts consent: not granted here.
    assert sorted(sent) == sorted([f"https://push.example.com/{p.id}", f"https://push.example.com/{th.id}"])
    assert r == {"sent": 1, "removed": 1, "held_until": None, "status": "done"}
    assert (
        await dbs.execute(select(PushSubscription).where(PushSubscription.user_id == th.id))
    ).first() is None
    night = datetime(2026, 12, 6, 16, 0, tzinfo=UTC)  # 23:00 WIB
    assert (await push.notify_alert(dbs, alert.id, now=night, sender=fake))["status"] == "held"
    alert.severity = Severity.urgent
    await dbs.commit()
    sent.clear()
    await client.post(
        f"/api/v1/patients/{p.id}/consents", headers=p.h, json={"kind": "caregiver_alerts", "granted": True}
    )
    assert (await push.notify_alert(dbs, alert.id, now=night, sender=fake))[
        "status"
    ] == "done"  # urgent ignores quiet hours
    assert f"https://push.example.com/{cg.id}" in sent
    assert (
        await client.delete(
            f"/api/v1/push/subscriptions?endpoint=https://push.example.com/{p.id}", headers=p.h
        )
    ).status_code == 204


async def test_triage_in_patient_list(client):
    th = await make_actor(client, "therapist", verified=True)
    ok, worry = await make_actor(client, "patient"), await make_actor(client, "patient")
    for p in (ok, worry):
        await consent(client, p)
        await link(client, p, th, "therapist")
    for k in range(5):
        await _sync(
            client,
            ok,
            {"sessions": [f.session(n_reps=1, started=datetime.now(UTC) - timedelta(days=k, hours=1))]},
        )
    await _sync(client, worry, {"symptom_checks": [f.symptom(pain=8)]})
    rows = (await client.get("/api/v1/patients", headers=th.h)).json()
    assert [r["id"] for r in rows][0] == str(worry.id)  # most urgent first
    w = rows[0]
    assert w["triage"] == "red" and "pain_high" in w["triage_reasons"]
    o = next(r for r in rows if r["id"] == str(ok.id))
    assert o["triage"] == "green" and o["practised_days_7"] == 5


async def test_pdf_and_csv_exports(client):
    from app.worker import build_report

    p = await make_actor(client, "patient")
    await consent(client, p)
    await _sync(client, p, {"sessions": [f.session(n_reps=3)], "symptom_checks": [f.symptom(pain=3)]})
    today = (datetime.now(UTC) + timedelta(hours=7)).date()
    rep = (
        await client.post(
            f"/api/v1/patients/{p.id}/reports",
            headers=p.h,
            json={"period_start": (today - timedelta(days=13)).isoformat(), "period_end": today.isoformat()},
        )
    ).json()
    assert (
        await client.get(f"/api/v1/reports/{rep['id']}/pdf", headers=p.h)
    ).status_code == 409  # not built yet
    assert await build_report({}, rep["id"]) == "ready"
    for lang, title, disclaimer in (
        ("id", "Laporan Latihan REGAIN", "bukan diagnosis"),
        ("en", "REGAIN Practice Report", "not a diagnosis"),
    ):
        r = await client.get(f"/api/v1/reports/{rep['id']}/pdf?lang={lang}", headers=p.h)
        assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
        text = " ".join(pg.extract_text() for pg in PdfReader(io.BytesIO(r.content)).pages)
        assert title in text and disclaimer in " ".join(text.split()) and "open_hand" in text
    for kind, n_cols in (("sessions", 12), ("reps", 12), ("symptoms", 7)):
        r = await client.get(f"/api/v1/patients/{p.id}/export.csv?kind={kind}", headers=p.h)
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
        rows = list(csv.reader(io.StringIO(r.text)))
        assert len(rows[0]) == n_cols and len(rows) >= 2 and all(len(x) == n_cols for x in rows)
    stranger = await make_actor(client, "therapist", verified=True)
    assert (await client.get(f"/api/v1/reports/{rep['id']}/pdf", headers=stranger.h)).status_code == 404


def test_pdf_report_carries_the_logo():
    """The report header embeds the REGAIN wordmark (a PNG image object), in both languages."""
    from app.services.pdf import _LOGO, build_pdf

    assert _LOGO.exists(), "run `make brand`"
    data = {
        "period": {"start": "2026-11-01", "end": "2026-11-28", "days": 28},
        "sessions": 0,
        "active_days": [],
        "planned_days": 0,
        "total_reps": 0,
        "symptoms": {},
        "alerts": {},
        "exercises": {},
    }
    for lang in ("id", "en"):
        pdf = build_pdf(data, patient_name="Demo", lang=lang, plan=[], versions=[])
        assert pdf[:5] == b"%PDF-" and b"/Subtype /Image" in pdf
