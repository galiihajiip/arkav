"""Catalog, programmes, links lifecycle, consents, personal models, alerts, reports & worker jobs, export, seed."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.models import CareLink
from tests import factories as f
from tests.conftest import consent, link, make_actor, make_admin


async def test_catalog_lists_live_and_planned_with_sources(client):
    ex = (await client.get("/api/v1/exercises")).json()
    slugs = {e["slug"] for e in ex}
    assert {"open_hand", "lift_wrist", "extend_elbow", "lift_object"} <= slugs
    assert {e["module"] for e in ex} >= {"hand", "upper_limb", "face", "speech", "cognition", "mirror", "adl"}
    assert all(e["data"]["sources"] for e in ex)
    live = [e for e in ex if e["status"] == "live"]
    exercises_live = [
        e
        for e in live
        if e["data"].get("kind")
        not in ("game", "face", "speech", "cognition", "mirror", "aot", "adl", "function_test", "sensor")
    ]
    assert len(exercises_live) == 15 and all(
        "rep" in e["data"] and "cues" in e["data"] for e in exercises_live
    )
    assert {e["slug"] for e in live if e["data"].get("kind") == "game"} == {
        "game_bloom",
        "game_catch",
        "game_pop",
        "game_balloon",
    }
    face = {e["slug"]: e["version"] for e in live if e["data"].get("kind") == "face"}
    assert face == {
        "face_smile": 2,
        "face_eyebrows": 2,
        "face_close_eyes": 2,
        "face_puff_cheeks": 2,
        "face_lips_side": 1,
    }
    speech = {e["slug"]: e["version"] for e in live if e["data"].get("kind") == "speech"}
    assert speech == {
        "speech_vowel": 2,
        "speech_pataka": 2,
        "speech_read": 1,
        "speech_phrase": 2,
        "speech_naming": 1,
        "speech_melody": 1,
        "speech_free": 1,
    }
    # Block 12: cognition games (pattern/search/daily replace their planned v1), mirror moves, AOT exemplars.
    cog = {e["slug"]: e["version"] for e in live if e["data"].get("kind") == "cognition"}
    assert cog == {
        "cog_pattern_memory": 2,
        "cog_visual_search": 2,
        "cog_sequence_memory": 1,
        "cog_daily_sequence": 2,
        "cog_stroop": 1,
    }
    mirror = {e["slug"]: e["version"] for e in live if e["data"].get("kind") == "mirror"}
    assert mirror["mirror_open_hand"] == 2 and len(mirror) == 6
    aot = [e for e in live if e["data"].get("kind") == "aot"]
    assert len(aot) == 12 and all(e["data"]["aot"]["source"] for e in aot)
    # Block 08: the four hand exercises are live as version 2 (v1 planned kept as history).
    tapping = next(e for e in ex if e["slug"] == "finger_tapping")
    assert (tapping["version"], tapping["status"]) == (2, "live")
    v1 = (await client.get("/api/v1/exercises/finger_tapping?version=1")).json()
    assert v1["status"] == "planned"
    hand = (await client.get("/api/v1/exercises?module=hand")).json()
    assert {e["module"] for e in hand} == {"hand"}
    assert (await client.get("/api/v1/exercises/nope")).json()["error"]["code"] == "exercise_unknown"


async def test_admin_publishes_new_exercise_version(client):
    admin = await make_admin(client)
    cur = (await client.get("/api/v1/exercises/face_smile")).json()
    body = {"module": "face", "status": "planned", "data": {**cur["data"], "default_sets": {"reps": 12}}}
    r = await client.put("/api/v1/admin/exercises/face_smile", headers=admin.h, json=body)
    assert r.status_code == 200 and r.json()["version"] == cur["version"] + 1
    assert (await client.get("/api/v1/exercises/face_smile?version=1")).json()["version"] == 1
    p = await make_actor(client, "patient")
    assert (
        await client.put("/api/v1/admin/exercises/finger_tapping", headers=p.h, json=body)
    ).status_code == 403


async def test_programme_versioning_and_unknown_exercise(client):
    p, th = await make_actor(client, "patient"), await make_actor(client, "therapist", verified=True)
    await link(client, p, th, "therapist")
    url = f"/api/v1/patients/{p.id}/programmes"
    assert (await client.get(f"/api/v1/patients/{p.id}/programme", headers=p.h)).json() is None
    r1 = await client.post(url, headers=th.h, json={"items": [{"exercise_slug": "open_hand", "reps": 8}]})
    assert r1.json()["items"][0]["posture_cues"] is False and r1.json()["items"][0]["amplify"] == 1.0
    cues = await client.post(
        url,
        headers=th.h,
        json={"items": [{"exercise_slug": "reach_side", "posture_cues": True, "amplify": 1.5}]},
    )
    assert cues.json()["items"][0]["posture_cues"] is True and cues.json()["version"] == 2
    bad_amp = await client.post(
        url, headers=th.h, json={"items": [{"exercise_slug": "reach_side", "amplify": 5}]}
    )
    assert bad_amp.status_code == 422
    r2 = await client.post(
        url, headers=th.h, json={"items": [{"exercise_slug": "lift_wrist"}], "notes": "v2"}
    )
    assert (r1.json()["version"], r2.json()["version"]) == (1, 3)
    assert r1.json()["items"][0]["exercise_version"] == 1
    active = (await client.get(f"/api/v1/patients/{p.id}/programme", headers=p.h)).json()
    assert active["version"] == 3 and active["notes"] == "v2"
    assert [x["version"] for x in (await client.get(url, headers=p.h)).json()] == [3, 2, 1]
    bad = await client.post(url, headers=th.h, json={"items": [{"exercise_slug": "moonwalk"}]})
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "exercise_unknown"


async def test_invite_codes_are_single_use_role_checked_and_expire(client, dbs):
    p = await make_actor(client, "patient")
    cg, th, cg2 = (
        await make_actor(client, "caregiver"),
        await make_actor(client, "therapist"),
        await make_actor(client, "caregiver"),
    )
    inv = (
        await client.post(f"/api/v1/patients/{p.id}/invites", headers=p.h, json={"relation": "caregiver"})
    ).json()
    assert len(inv["code"]) == 9 and inv["code"][4] == "-"
    r = await client.post("/api/v1/links/accept", headers=th.h, json={"code": inv["code"]})
    assert r.status_code == 403 and r.json()["error"]["code"] == "invite_role_mismatch"
    lowered = inv["code"].lower().replace("-", " ")
    ok = await client.post("/api/v1/links/accept", headers=cg.h, json={"code": lowered})
    assert ok.status_code == 200 and ok.json()["status"] == "active"
    again = await client.post("/api/v1/links/accept", headers=cg2.h, json={"code": inv["code"]})
    assert again.status_code == 404 and again.json()["error"]["code"] == "invite_invalid"
    # Expired code
    inv2 = (
        await client.post(f"/api/v1/patients/{p.id}/invites", headers=p.h, json={"relation": "caregiver"})
    ).json()
    await dbs.execute(
        update(CareLink)
        .where(CareLink.id == uuid.UUID(inv2["link_id"]))
        .values(code_expires_at=datetime.now(UTC) - timedelta(minutes=1))
    )
    await dbs.commit()
    assert (
        await client.post("/api/v1/links/accept", headers=cg2.h, json={"code": inv2["code"]})
    ).status_code == 404
    # Already linked
    inv3 = (
        await client.post(f"/api/v1/patients/{p.id}/invites", headers=p.h, json={"relation": "caregiver"})
    ).json()
    r = await client.post("/api/v1/links/accept", headers=cg.h, json={"code": inv3["code"]})
    assert r.status_code == 409 and r.json()["error"]["code"] == "already_linked"
    links = (await client.get(f"/api/v1/patients/{p.id}/links", headers=p.h)).json()
    assert {(x["status"], x["member_id"]) for x in links} >= {("active", cg.id)}
    mine = (await client.get("/api/v1/links/mine", headers=cg.h)).json()
    assert [m["patient_id"] for m in mine] == [p.id]


async def test_member_can_leave_and_patient_can_revoke(client):
    p, cg, th = (
        await make_actor(client, "patient"),
        await make_actor(client, "caregiver"),
        await make_actor(client, "therapist", verified=True),
    )
    l_cg = await link(client, p, cg, "caregiver")
    l_th = await link(client, p, th, "therapist")
    stranger = await make_actor(client, "caregiver")
    assert (await client.delete(f"/api/v1/links/{l_cg}", headers=stranger.h)).status_code == 404
    assert (await client.delete(f"/api/v1/links/{l_cg}", headers=cg.h)).status_code == 204
    assert (await client.get(f"/api/v1/patients/{p.id}", headers=cg.h)).status_code == 404
    assert (await client.delete(f"/api/v1/links/{l_th}", headers=p.h)).status_code == 204
    assert (await client.get(f"/api/v1/patients/{p.id}", headers=th.h)).status_code == 404
    assert (await client.delete(f"/api/v1/links/{l_th}", headers=p.h)).status_code == 404
    hist = (await client.get(f"/api/v1/patients/{p.id}/links?include_revoked=true", headers=p.h)).json()
    assert sum(x["status"] == "revoked" for x in hist) == 2


async def test_consents_are_history_with_latest_state(client, dbs):
    from app.models import Consent

    p = await make_actor(client, "patient")
    state = {
        c["kind"]: c["granted"]
        for c in (await client.get(f"/api/v1/patients/{p.id}/consents", headers=p.h)).json()
    }
    assert state == {"cloud_sync": False, "caregiver_alerts": False, "ai_summary": False, "research": False}
    await consent(client, p, "ai_summary", True)
    await consent(client, p, "ai_summary", False)
    await consent(client, p, "ai_summary", True)
    state = {
        c["kind"]: c["granted"]
        for c in (await client.get(f"/api/v1/patients/{p.id}/consents", headers=p.h)).json()
    }
    assert state["ai_summary"] is True
    rows = (await dbs.execute(select(Consent).where(Consent.patient_id == uuid.UUID(p.id)))).scalars().all()
    assert len(rows) == 3


async def test_profile_update_by_therapist(client):
    p, th = await make_actor(client, "patient"), await make_actor(client, "therapist", verified=True)
    await link(client, p, th, "therapist")
    r = await client.patch(
        f"/api/v1/patients/{p.id}/profile",
        headers=th.h,
        json={"affected_side": "left", "impairments": ["hand", "speech"], "birth_year": 1955},
    )
    assert r.status_code == 200 and r.json()["profile"]["affected_side"] == "left"
    bad = await client.patch(
        f"/api/v1/patients/{p.id}/profile", headers=th.h, json={"impairments": ["magic"]}
    )
    assert bad.status_code == 422


async def test_personal_model_versions_and_shape(client):
    p = await make_actor(client, "patient")
    url = f"/api/v1/patients/{p.id}/personal-models"
    v1 = await client.post(url, headers=p.h, json=f.personal_model())
    v2 = await client.post(url, headers=p.h, json=f.personal_model(n_reps=30))
    other_side = await client.post(url, headers=p.h, json=f.personal_model(side="left"))
    assert (v1.json()["version"], v2.json()["version"], other_side.json()["version"]) == (1, 2, 1)
    latest = (await client.get(url, headers=p.h)).json()
    assert sorted((m["side"], m["version"]) for m in latest) == [("left", 1), ("right", 2)]
    broken = f.personal_model()
    broken["model"]["w"] = [1.0]
    assert (await client.post(url, headers=p.h, json=broken)).status_code == 422


async def test_alert_ack(client):
    p = await make_actor(client, "patient")
    await consent(client, p)
    cg = await make_actor(client, "caregiver")
    await link(client, p, cg, "caregiver")
    r = await client.post(
        f"/api/v1/patients/{p.id}/symptoms", headers=cg.h, json=f.symptom(red_flags=["fall"])
    )
    assert r.json()["alerts_created"] == 1
    alert = (await client.get(f"/api/v1/patients/{p.id}/alerts", headers=p.h)).json()[0]
    assert alert["message_key"] == "alerts.red_flag"
    acked = (await client.post(f"/api/v1/alerts/{alert['id']}/ack", headers=cg.h)).json()
    assert acked["acknowledged_by"] == cg.id
    assert (await client.get(f"/api/v1/patients/{p.id}/alerts?open_only=true", headers=p.h)).json() == []
    summary = (await client.get("/api/v1/patients", headers=cg.h)).json()[0]
    assert summary["open_alerts"] == 0


async def test_report_job_and_trend_rules(client):
    from app.worker import build_report, evaluate_patient, inactivity_scan

    p = await make_actor(client, "patient")
    await consent(client, p)
    th = await make_actor(client, "therapist", verified=True)
    await link(client, p, th, "therapist")
    await client.post(
        f"/api/v1/patients/{p.id}/programmes",
        headers=th.h,
        json={"items": [{"exercise_slug": "open_hand", "days_per_week": 7}]},
    )
    now = datetime.now(UTC)
    # 7 good sessions then 3 weak ones → performance drop
    ss = []
    for i in range(10):
        weak = i >= 7
        s = f.session(started=now - timedelta(days=10 - i), n_reps=3)
        s["attempts"][0]["reps_completed"] = 2 if weak else 10
        ss.append(s)
    r = await client.post(
        f"/api/v1/patients/{p.id}/sync",
        headers=p.h,
        json={"sessions": ss, "symptom_checks": [f.symptom(pain=4)]},
    )
    assert r.status_code == 200
    # Reports count Indonesian (WIB) days: build "today" in WIB, or the test fails between 00:00 and 07:00 WIB.
    wib_today = (now + timedelta(hours=7)).date()
    start, end = wib_today - timedelta(days=12), wib_today
    rep = await client.post(
        f"/api/v1/patients/{p.id}/reports",
        headers=th.h,
        json={"period_start": start.isoformat(), "period_end": end.isoformat()},
    )
    assert rep.status_code == 202 and rep.json()["status"] == "pending"
    assert await build_report({}, rep.json()["id"]) == "ready"
    data = (await client.get(f"/api/v1/reports/{rep.json()['id']}", headers=p.h)).json()
    assert data["status"] == "ready"
    d = data["data"]
    assert d["sessions"] == 10 and d["total_reps"] == 76 and d["planned_days"] == 13
    assert d["exercises"]["open_hand"]["attempts"] == 10 and d["symptoms"]["mean_pain"] == 4.0
    assert d["disclaimer_key"] == "report.not_diagnosis"
    assert await evaluate_patient({}, p.id) == 1
    assert await evaluate_patient({}, p.id) == 0  # one per week
    kinds = [a["kind"] for a in (await client.get(f"/api/v1/patients/{p.id}/alerts", headers=p.h)).json()]
    assert "performance_drop" in kinds
    # Inactivity: a consented patient with no sessions gets one info alert per day.
    idle = await make_actor(client, "patient")
    await consent(client, idle)
    day = (now + timedelta(days=1)).date().isoformat()
    first = await inactivity_scan({}, today=day)
    assert first >= 1 and await inactivity_scan({}, today=day) == 0
    kinds = [
        a["kind"] for a in (await client.get(f"/api/v1/patients/{idle.id}/alerts", headers=idle.h)).json()
    ]
    assert kinds == ["inactivity"]
    bad = await client.post(
        f"/api/v1/patients/{p.id}/reports",
        headers=p.h,
        json={"period_start": "2026-01-01", "period_end": "2026-12-01"},
    )
    assert bad.status_code == 422


async def test_export_contains_everything_but_secrets(client):
    p = await make_actor(client, "patient")
    await consent(client, p)
    await client.post(
        f"/api/v1/patients/{p.id}/sync",
        headers=p.h,
        json={"sessions": [f.session()], "calibrations": [f.calibration()], "symptom_checks": [f.symptom()]},
    )
    r = await client.get(f"/api/v1/patients/{p.id}/export", headers=p.h)
    assert r.status_code == 200
    d = r.json()
    assert len(d["sessions"]) == 1 and len(d["reps"]) == 3 and len(d["calibrations"]) == 1
    assert "password_hash" not in r.text and "token_hash" not in r.text
    log = (await client.get(f"/api/v1/patients/{p.id}/access-log", headers=p.h)).json()
    assert log[0]["action"] == "data.export"


async def test_admin_lists_and_verifies_therapists(client):
    admin, th = await make_admin(client), await make_actor(client, "therapist")
    users = (await client.get("/api/v1/admin/users?role=therapist", headers=admin.h)).json()
    assert th.id in [u["id"] for u in users]
    assert (await client.post(f"/api/v1/admin/users/{th.id}/verify", headers=admin.h)).json()[
        "verified"
    ] is True
    audit = (await client.get("/api/v1/admin/audit", headers=admin.h)).json()
    assert audit[0]["action"] == "admin.verify_therapist"
    p = await make_actor(client, "patient")
    assert (await client.post(f"/api/v1/admin/users/{p.id}/verify", headers=admin.h)).status_code == 404
    assert (await client.get("/api/v1/admin/users", headers=th.h)).status_code == 403


async def test_demo_seed_is_idempotent(client, dbs):
    from sqlalchemy import func

    from app.models import TrainingSession, User
    from app.seed import seed_demo

    await seed_demo(dbs)
    n_users = (await dbs.execute(select(func.count()).select_from(User).where(User.is_synthetic))).scalar()
    n_sess = (await dbs.execute(select(func.count()).select_from(TrainingSession))).scalar()
    await seed_demo(dbs)
    assert (
        await dbs.execute(select(func.count()).select_from(User).where(User.is_synthetic))
    ).scalar() == n_users
    assert (await dbs.execute(select(func.count()).select_from(TrainingSession))).scalar() == n_sess
    r = await client.post(
        "/api/v1/auth/login",
        json={"login": "terapis@demo.example.com", "password": "regain-demo-2026", "transport": "bearer"},
    )
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    pts = (await client.get("/api/v1/patients", headers=h)).json()
    assert len(pts) == 2 and all(x["is_synthetic"] and x["display_name"].startswith("Demo") for x in pts)
    assert all(x["last_session_at"] for x in pts)
