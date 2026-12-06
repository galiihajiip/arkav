"""Block 15: emergency details on the profile, consent history, access log with names, safety red flags → alerts."""

import uuid
from datetime import UTC, datetime

from tests.conftest import consent, link, make_actor


async def test_emergency_details_are_typed_and_merged(client):
    p = await make_actor(client, "patient")
    url = f"/api/v1/patients/{p.id}/profile"
    r = await client.patch(url, headers=p.h, json={"extra": {"onboarded": True}})
    assert r.status_code == 200
    r = await client.patch(
        url,
        headers=p.h,
        json={
            "emergency": {"family_name": "Sari", "family_phone": "+62 812-3456 7890", "blood_thinner": "yes"}
        },
    )
    assert r.status_code == 200, r.text
    prof = r.json()["profile"]
    assert prof["emergency"] == {
        "family_name": "Sari",
        "family_phone": "+62 812-3456 7890",
        "address": None,
        "blood_thinner": "yes",
        "notes": None,
    }
    assert prof["extra"] == {"onboarded": True}  # other keys kept; emergency not duplicated in extra
    # Validation: letters in the phone, too few digits, unknown field, oversized notes.
    for bad in ({"family_phone": "call me"}, {"family_phone": "123"}, {"blood": "x"}, {"notes": "x" * 301}):
        assert (await client.patch(url, headers=p.h, json={"emergency": bad})).status_code == 422
    # Clearing it.
    r = await client.patch(url, headers=p.h, json={"emergency": None})
    assert r.json()["profile"]["emergency"] is None and r.json()["profile"]["extra"] == {"onboarded": True}


async def test_family_sees_emergency_details_stranger_does_not(client):
    p, cg, stranger = [await make_actor(client, r) for r in ("patient", "caregiver", "caregiver")]
    await link(client, p, cg, "caregiver")
    await client.patch(
        f"/api/v1/patients/{p.id}/profile", headers=p.h, json={"emergency": {"address": "Jl. Mawar 1"}}
    )
    assert (await client.get(f"/api/v1/patients/{p.id}", headers=cg.h)).json()["profile"]["emergency"][
        "address"
    ] == "Jl. Mawar 1"
    assert (await client.get(f"/api/v1/patients/{p.id}", headers=stranger.h)).status_code == 404


async def test_consent_history_newest_first(client):
    p, cg = await make_actor(client, "patient"), await make_actor(client, "caregiver")
    await consent(client, p, "cloud_sync", True)
    await consent(client, p, "research", True)
    await consent(client, p, "research", False)
    hist = (await client.get(f"/api/v1/patients/{p.id}/consents/history", headers=p.h)).json()
    assert [(h["kind"], h["granted"], h["by_patient"]) for h in hist] == [
        ("research", False, True),
        ("research", True, True),
        ("cloud_sync", True, True),
    ]
    assert (await client.get(f"/api/v1/patients/{p.id}/consents/history", headers=cg.h)).status_code == 404


async def test_access_log_names_the_actor(client):
    p, cg = await make_actor(client, "patient"), await make_actor(client, "caregiver")
    await link(client, p, cg, "caregiver")
    await client.get(f"/api/v1/patients/{p.id}", headers=cg.h)
    log = (await client.get(f"/api/v1/patients/{p.id}/access-log", headers=p.h)).json()
    read = next(e for e in log if e["action"] == "patient.read")
    assert read["actor_id"] == cg.id and read["actor_name"]


async def test_pre_session_red_flag_creates_urgent_alert(client):
    p, cg = await make_actor(client, "patient"), await make_actor(client, "caregiver")
    await link(client, p, cg, "caregiver")
    await consent(client, p, "cloud_sync", True)
    body = {
        "id": str(uuid.uuid4()),
        "context": "pre_session",
        "pain": 2,
        "fatigue": 3,
        "red_flags": ["chest_pain", "shortness_of_breath"],
        "recorded_at": datetime.now(UTC).isoformat(),
    }
    r = await client.post(f"/api/v1/patients/{p.id}/symptoms", headers=p.h, json=body)
    assert r.status_code == 200
    # Idempotent: the outbox may resend the same check.
    assert (await client.post(f"/api/v1/patients/{p.id}/symptoms", headers=p.h, json=body)).status_code == 200
    alerts = (await client.get(f"/api/v1/patients/{p.id}/alerts", headers=cg.h)).json()
    red = [a for a in alerts if a["kind"] == "red_flag"]
    assert len(red) == 1 and red[0]["severity"] == "urgent"


async def test_self_check_befast_positive_creates_alert(client):
    p = await make_actor(client, "patient")
    await consent(client, p, "cloud_sync", True)
    body = {
        "assessments": [
            {
                "id": str(uuid.uuid4()),
                "kind": "befast",
                "recorded_at": datetime.now(UTC).isoformat(),
                "data": {
                    "source": "self_check",
                    "positive": ["F", "A"],
                    "items": {"F": "concerning", "A": "concerning", "S": "not_seen"},
                },
            }
        ]
    }
    assert (await client.post(f"/api/v1/patients/{p.id}/sync", headers=p.h, json=body)).status_code == 200
    alerts = (await client.get(f"/api/v1/patients/{p.id}/alerts", headers=p.h)).json()
    assert [a["kind"] for a in alerts] == ["befast"]


async def test_full_export_is_rate_limited_per_user(client):
    from app.config import get_settings

    p = await make_actor(client, "patient")
    limit = get_settings().rl_export_per_user
    codes = [
        (await client.get(f"/api/v1/patients/{p.id}/export", headers=p.h)).status_code
        for _ in range(limit + 1)
    ]
    assert codes[:limit] == [200] * limit and codes[-1] == 429
