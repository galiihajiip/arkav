"""Offline sync: idempotency, last-writer-wins, label preservation, conflicts, isolation, concurrency."""

import asyncio
import copy
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select

from app.models import Rep, TrainingSession
from tests import factories as f
from tests.conftest import consent, link, make_actor


@pytest.fixture
async def patient(client):
    p = await make_actor(client, "patient")
    await consent(client, p)
    return p


async def sync(client, p, body, h=None):
    r = await client.post(f"/api/v1/patients/{p.id}/sync", headers=h or p.h, json=body)
    assert r.status_code == 200, r.text
    return r.json()


def statuses(out):
    return [(x["kind"], x["status"], x.get("code")) for x in out["results"]]


async def test_create_then_resend_is_unchanged(client, patient, dbs):
    s = f.session(n_attempts=2, n_reps=4)
    body = {
        "sessions": [s],
        "calibrations": [f.calibration()],
        "assessments": [f.assessment()],
        "symptom_checks": [f.symptom()],
    }
    first = await sync(client, patient, body)
    assert sorted(x[1] for x in statuses(first)) == ["created"] * 4
    again = await sync(client, patient, body)
    assert sorted(x[1] for x in statuses(again)) == ["unchanged"] * 4
    n = (await dbs.execute(select(func.count()).select_from(Rep))).scalar()
    detail = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()
    assert len(detail["attempts"]) == 2 and sum(len(a["reps"]) for a in detail["attempts"]) == 8
    assert detail["reps_completed"] == 8 and detail["exercises"] == ["open_hand"]
    await sync(client, patient, body)
    assert (await dbs.execute(select(func.count()).select_from(Rep))).scalar() == n


async def test_newer_copy_updates_and_adds_children_older_is_ignored(client, patient):
    s = f.session(n_reps=2)
    await sync(client, patient, {"sessions": [s]})
    newer = copy.deepcopy(s)
    t = datetime.fromisoformat(s["client_updated_at"]) + timedelta(minutes=1)
    newer["client_updated_at"] = t.isoformat()
    newer["attempts"][0]["reps"].append(f.rep(2))
    newer["attempts"][0]["reps_completed"] = 3
    newer["attempts"].append(f.attempt(1, slug="lift_wrist"))
    assert statuses(await sync(client, patient, {"sessions": [newer]})) == [("session", "updated", None)]
    older = copy.deepcopy(s)
    older["client_updated_at"] = (t - timedelta(minutes=5)).isoformat()
    older["attempts"] = []
    assert statuses(await sync(client, patient, {"sessions": [older]})) == [("session", "unchanged", None)]
    d = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()
    assert len(d["attempts"]) == 2 and d["reps_completed"] == 4
    # Children are never deleted by a newer copy that omits them.
    newest = copy.deepcopy(newer)
    newest["client_updated_at"] = (t + timedelta(minutes=1)).isoformat()
    newest["attempts"] = newest["attempts"][:1]
    await sync(client, patient, {"sessions": [newest]})
    d = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()
    assert len(d["attempts"]) == 2


async def test_device_update_never_overwrites_therapist_label(client, patient):
    th = await make_actor(client, "therapist", verified=True)
    await link(client, patient, th, "therapist")
    s = f.session(n_reps=1)
    await sync(client, patient, {"sessions": [s]})
    rep_id = s["attempts"][0]["reps"][0]["id"]
    r = await client.put(f"/api/v1/reps/{rep_id}/label", headers=th.h, json={"label": "incomplete"})
    assert r.status_code == 200 and r.json()["label"] == "incomplete"
    s2 = copy.deepcopy(s)
    s2["client_updated_at"] = (
        datetime.fromisoformat(s["client_updated_at"]) + timedelta(minutes=1)
    ).isoformat()
    s2["attempts"][0]["reps"][0]["peak"] = 0.42
    await sync(client, patient, {"sessions": [s2]})
    rep = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()["attempts"][0]["reps"][
        0
    ]
    assert rep["peak"] == 0.42 and rep["label"] == "incomplete" and rep["labelled_by"] == th.id
    r = await client.put(f"/api/v1/reps/{rep_id}/label", headers=th.h, json={"label": None})
    assert r.json()["label"] is None and r.json()["labelled_by"] is None


async def test_ids_owned_by_another_patient_are_rejected(client, patient):
    other = await make_actor(client, "patient")
    await consent(client, other)
    s, cal = f.session(), f.calibration()
    await sync(client, other, {"sessions": [s], "calibrations": [cal]})
    stolen = copy.deepcopy(s)
    stolen["client_updated_at"] = (datetime.now(UTC)).isoformat()
    out = await sync(client, patient, {"sessions": [stolen], "calibrations": [cal]})
    assert sorted(statuses(out)) == [
        ("calibration", "rejected", "id_conflict"),
        ("session", "rejected", "id_conflict"),
    ]
    # Attempt id reused under a different session of the same patient → rejected, nothing half-written.
    hijack = f.session(attempts=[copy.deepcopy(s["attempts"][0])])
    assert statuses(await sync(client, patient, {"sessions": [hijack]})) == [
        ("session", "rejected", "id_conflict")
    ]
    assert (await client.get(f"/api/v1/sessions/{hijack['id']}", headers=patient.h)).status_code == 404


async def test_one_bad_item_does_not_fail_the_batch(client, patient):
    a, b = f.session(), f.session()
    other = await make_actor(client, "patient")
    await consent(client, other)
    await sync(client, other, {"sessions": [b]})
    c = f.session()
    out = await sync(client, patient, {"sessions": [a, b, c]})
    assert [x[1] for x in statuses(out)] == ["created", "rejected", "created"]


async def test_concurrent_identical_uploads_create_once(client, patient, dbs):
    s = f.session(n_attempts=3, n_reps=10)
    results = await asyncio.gather(
        *[
            client.post(f"/api/v1/patients/{patient.id}/sync", headers=patient.h, json={"sessions": [s]})
            for _ in range(12)
        ]
    )
    st = [r.json()["results"][0]["status"] for r in results]
    assert all(r.status_code == 200 for r in results)
    assert st.count("created") == 1 and st.count("unchanged") == 11, st
    n = (
        await dbs.execute(
            select(func.count()).select_from(TrainingSession).where(TrainingSession.id == uuid.UUID(s["id"]))
        )
    ).scalar()
    assert n == 1


async def test_sync_requires_cloud_sync_consent_and_withdrawal_blocks_it(client):
    p = await make_actor(client, "patient")
    r = await client.post(f"/api/v1/patients/{p.id}/sync", headers=p.h, json={"sessions": [f.session()]})
    assert r.status_code == 403 and r.json()["error"]["code"] == "consent_required"
    await consent(client, p)
    assert (await client.post(f"/api/v1/patients/{p.id}/sync", headers=p.h, json={})).status_code == 200
    await consent(client, p, granted=False)
    r = await client.post(f"/api/v1/patients/{p.id}/sync", headers=p.h, json={})
    assert r.status_code == 403


async def test_caregiver_upload_records_who_recorded(client, patient):
    cg = await make_actor(client, "caregiver")
    await link(client, patient, cg, "caregiver")
    s = f.session()
    await sync(client, patient, {"sessions": [s]}, h=cg.h)
    d = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()
    assert d["recorded_by"] == cg.id


@pytest.mark.parametrize(
    "mutate,loc",
    [
        (lambda s: s["attempts"][0]["reps"][0].update(peak="NaN"), "peak"),
        (lambda s: s["attempts"][0]["reps"][0].update(ended_ms=1, started_ms=5), "reps"),
        (
            lambda s: s["attempts"][0]["reps"].append(
                dict(s["attempts"][0]["reps"][0], id=str(uuid.uuid4()))
            ),
            "attempts",
        ),
        (lambda s: s.update(started_at=(datetime.now(UTC) + timedelta(days=3)).isoformat()), "started_at"),
        (lambda s: s.update(started_at="2026-01-01T10:00:00"), "started_at"),  # naive timestamp
        (lambda s: s.update(started_at="2019-01-01T10:00:00+00:00"), "started_at"),
        (lambda s: s["attempts"][0].update(exercise_slug="DROP TABLE"), "exercise_slug"),
        (lambda s: s["attempts"][0]["reps"][0].update(personal_score=1.5), "personal_score"),
        (lambda s: s["attempts"][0]["reps"][0].update(quality_flags=["made_up"]), "quality_flags"),
        (
            lambda s: s["attempts"][0]["reps"][0].update(features={f"k{i}": 1.0 for i in range(65)}),
            "features",
        ),
        (lambda s: s.update(video="base64..."), "video"),
        (
            lambda s: s["attempts"].append(
                dict(f.attempt(1), reps=[dict(s["attempts"][0]["reps"][0], idx=0)])
            ),
            "sessions",
        ),  # extra fields (e.g. raw media) are refused
    ],
)
async def test_invalid_payloads_are_refused_with_field_details(client, patient, mutate, loc):
    s = f.session()
    mutate(s)
    r = await client.post(f"/api/v1/patients/{patient.id}/sync", headers=patient.h, json={"sessions": [s]})
    assert r.status_code == 422, r.text
    err = r.json()["error"]
    assert err["code"] == "validation_error" and err["message_key"] == "errors.validation_error"
    assert any(loc in map(str, d["loc"]) for d in err["details"]), err["details"]


async def test_red_flag_and_high_pain_create_alerts_inline_once(client, patient):
    sc = f.symptom(pain=8, red_flags=["chest_pain"])
    out = await sync(client, patient, {"symptom_checks": [sc]})
    assert out["alerts_created"] == 2
    again = await sync(client, patient, {"symptom_checks": [sc]})
    assert again["alerts_created"] == 0
    alerts = (
        await client.get(f"/api/v1/patients/{patient.id}/alerts?open_only=true", headers=patient.h)
    ).json()
    kinds = sorted(a["kind"] for a in alerts)
    assert kinds == ["high_pain", "red_flag"]
    assert {a["severity"] for a in alerts} == {"urgent", "warning"}


async def test_befast_assessment_creates_urgent_alert(client, patient):
    out = await sync(
        client, patient, {"assessments": [f.assessment(kind="befast", data={"positive": ["face"]})]}
    )
    assert out["alerts_created"] == 1


async def test_face_check_much_different_creates_urgent_alert(client, patient):
    out = await sync(
        client,
        patient,
        {
            "assessments": [
                f.assessment(kind="face", data={"level": "much_different", "drivers": ["mouth_v"]}),
                f.assessment(kind="face", data={"level": "different", "drivers": ["eye"]}),
                f.assessment(kind="face", data={"level": "similar"}),
            ]
        },
    )
    assert out["alerts_created"] == 1
    alerts = (await client.get(f"/api/v1/patients/{patient.id}/alerts", headers=patient.h)).json()
    face = [a for a in alerts if a["kind"] == "face_change"]
    assert len(face) == 1 and face[0]["severity"] == "urgent"
    assert face[0]["data"]["drivers"] == ["mouth_v"]


async def test_speech_session_syncs_audio_attempt_metrics(client, patient):
    a = f.attempt(2, slug="speech_read", exercise_version=1, framing="audio", side="none")
    a["reps"][0]["features"] = {"words_clear": 4, "words_total": 5, "wer": 0.2, "speech_rate": 3.1}
    a["summary"] = {"lang": "id", "items": ["water", "weather"], "unclear": ["putih"]}
    await sync(client, patient, {"sessions": [f.session(attempts=[a])]})
    s = (await client.get(f"/api/v1/patients/{patient.id}/sessions", headers=patient.h)).json()["items"][0]
    d = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()
    got = d["attempts"][0]
    assert (got["exercise_slug"], got["framing"]) == ("speech_read", "audio")
    assert got["reps"][0]["features"]["words_clear"] == 4
    assert got["summary"]["unclear"] == ["putih"]


async def test_cognition_and_mirror_sessions_sync(client, patient):
    """Block 12: a touch-only cognition game (no framing) and a mirror-therapy attempt sync with their numbers."""
    cog = f.attempt(2, slug="cog_visual_search", exercise_version=2, framing=None, side="none")
    cog["reps"][0]["features"] = {
        "level": 2,
        "pass": 1,
        "hits": 4,
        "misses": 0,
        "left_misses": 0,
        "right_misses": 0,
        "first_x": 0.12,
    }
    cog["summary"] = {
        "level_start": 1,
        "level_end": 2,
        "input": "touch",
        "left_miss_rate": 0.0,
        "side_flag": "none",
    }
    mir = f.attempt(2, slug="mirror_arm_raise", exercise_version=1, framing="upper_body", side="left")
    mir["reps"][1]["features"] = {"segment": 1, "affected_range_own": 41.5, "own_vs_healthy": 0.46}
    mir["summary"] = {"comfort": "fine", "sets_done": 2, "mirror_fps": 30}
    await sync(client, patient, {"sessions": [f.session(attempts=[cog, mir])]})
    s = (await client.get(f"/api/v1/patients/{patient.id}/sessions", headers=patient.h)).json()["items"][0]
    d = (await client.get(f"/api/v1/sessions/{s['id']}", headers=patient.h)).json()
    got = {a["exercise_slug"]: a for a in d["attempts"]}
    assert got["cog_visual_search"]["framing"] is None
    assert got["cog_visual_search"]["reps"][0]["features"]["first_x"] == 0.12
    assert got["mirror_arm_raise"]["reps"][1]["features"]["own_vs_healthy"] == 0.46


async def test_calibration_range_must_be_ordered(client, patient):
    r = await client.post(
        f"/api/v1/patients/{patient.id}/sync",
        headers=patient.h,
        json={"calibrations": [f.calibration(values={"lo": 0.6, "hi": 0.2})]},
    )
    assert r.status_code == 422
    await sync(
        client,
        patient,
        {
            "calibrations": [
                f.calibration(
                    recorded_at=(datetime.now(UTC) - timedelta(days=1)).isoformat(),
                    values={"lo": 0.1, "hi": 0.5},
                ),
                f.calibration(values={"lo": 0.2, "hi": 0.7}),
            ]
        },
    )
    cals = (await client.get(f"/api/v1/patients/{patient.id}/calibrations", headers=patient.h)).json()
    assert len(cals) == 1 and cals[0]["values"] == {"lo": 0.2, "hi": 0.7}


async def test_sessions_pagination(client, patient):
    base = datetime.now(UTC) - timedelta(days=2)
    ss = [f.session(started=base + timedelta(minutes=i)) for i in range(7)]
    await sync(client, patient, {"sessions": ss})
    seen, cursor = [], None
    while True:
        q = f"?limit=3&cursor={cursor}" if cursor else "?limit=3"
        page = (await client.get(f"/api/v1/patients/{patient.id}/sessions{q}", headers=patient.h)).json()
        seen += [s["id"] for s in page["items"]]
        cursor = page["next_cursor"]
        if not cursor:
            break
    assert seen == [s["id"] for s in reversed(ss)]
    bad = await client.get(f"/api/v1/patients/{patient.id}/sessions?cursor=nonsense", headers=patient.h)
    assert bad.status_code == 422


def trace(n=5):
    return {"fps": 10, "side": "right", "frames": [[i * 100, *([500] * 42)] for i in range(n)] + [[n * 100]]}


async def test_trace_is_stored_replayable_and_never_erased_by_a_newer_copy(client, patient):
    th = await make_actor(client, "therapist", verified=True)
    await link(client, patient, th, "therapist")
    s = f.session(n_reps=2)
    s["attempts"][0]["trace"] = trace()
    await sync(client, patient, {"sessions": [s]})
    d = (await client.get(f"/api/v1/sessions/{s['id']}", headers=th.h)).json()
    assert d["attempts"][0]["has_trace"] is True and "trace" not in d["attempts"][0]
    aid = s["attempts"][0]["id"]
    tr = (await client.get(f"/api/v1/attempts/{aid}/trace", headers=th.h)).json()
    assert tr["fps"] == 10 and len(tr["frames"]) == 6 and tr["exercise_slug"] == "open_hand"
    newer = copy.deepcopy(s)
    newer["client_updated_at"] = (
        datetime.fromisoformat(s["client_updated_at"]) + timedelta(minutes=1)
    ).isoformat()
    del newer["attempts"][0]["trace"]
    await sync(client, patient, {"sessions": [newer]})
    assert (await client.get(f"/api/v1/attempts/{aid}/trace", headers=th.h)).status_code == 200
    stranger = await make_actor(client, "caregiver")
    assert (await client.get(f"/api/v1/attempts/{aid}/trace", headers=stranger.h)).status_code == 404
    export = (await client.get(f"/api/v1/patients/{patient.id}/export", headers=patient.h)).json()
    assert export["attempts"][0]["trace"]["fps"] == 10


@pytest.mark.parametrize(
    "bad",
    [
        {"fps": 30, "side": "right", "frames": []},
        {"fps": 10, "side": "right", "frames": [[0, 1, 2]]},
        {"fps": 10, "side": "right", "frames": [[0, *([5000] * 42)]]},
        {"fps": 10, "side": "right", "frames": [[0]] * 901},
    ],
)
async def test_trace_validation(client, patient, bad):
    s = f.session()
    s["attempts"][0]["trace"] = bad
    r = await client.post(f"/api/v1/patients/{patient.id}/sync", headers=patient.h, json={"sessions": [s]})
    assert r.status_code == 422


async def test_arm_trace_layout(client, patient):
    s = f.session(n_reps=1)
    s["attempts"][0]["trace"] = {
        "fps": 10,
        "side": "left",
        "layout": "arm",
        "frames": [[0, *([400] * 18)], [100]],
    }
    await sync(client, patient, {"sessions": [s]})
    tr = (await client.get(f"/api/v1/attempts/{s['attempts'][0]['id']}/trace", headers=patient.h)).json()
    assert tr["layout"] == "arm" and len(tr["frames"][0]) == 19
    bad = f.session()
    bad["attempts"][0]["trace"] = {"fps": 10, "side": "left", "layout": "arm", "frames": [[0, *([400] * 42)]]}
    r = await client.post(f"/api/v1/patients/{patient.id}/sync", headers=patient.h, json={"sessions": [bad]})
    assert r.status_code == 422


async def test_reps_listing_review_queue_and_training_set(client, patient):
    """M11: the therapist's review queue (abstained, unlabelled), the labelled training set, filters and access."""
    th = await make_actor(client, "therapist", verified=True)
    await link(client, patient, th, "therapist")
    s = f.session(n_reps=4)
    a = s["attempts"][0]
    for i, r in enumerate(a["reps"]):
        r["abstained"] = i % 2 == 1
        r["features"] = {"cf_open_rng": 1.0 + i, "rom": 0.8}
    a["reps"][3]["outcome"] = "aborted"
    other = f.session(n_reps=2)
    other["attempts"][0]["exercise_slug"] = "lift_wrist"
    await sync(client, patient, {"sessions": [s, other]})
    url = f"/api/v1/patients/{patient.id}/reps"
    every = (await client.get(url, headers=th.h)).json()
    assert len(every) == 5  # aborted attempts are not reps to judge
    assert {r["exercise_slug"] for r in every} == {"open_hand", "lift_wrist"}
    queue = (await client.get(url + "?abstained=true&labelled=false", headers=th.h)).json()
    assert [r["idx"] for r in queue] == [1]
    assert queue[0]["session_id"] == s["id"] and queue[0]["features"]["cf_open_rng"] == 2.0
    lab = await client.put(
        f"/api/v1/reps/{queue[0]['id']}/label", headers=th.h, json={"label": "compensation"}
    )
    assert lab.status_code == 200
    assert (await client.get(url + "?abstained=true&labelled=false", headers=th.h)).json() == []
    train = (await client.get(url + "?exercise_slug=open_hand&side=right&labelled=true", headers=th.h)).json()
    assert [(r["idx"], r["label"]) for r in train] == [(1, "compensation")]
    assert (await client.get(url + "?exercise_slug=Bad-Slug", headers=th.h)).status_code == 422
    stranger = await make_actor(client, "therapist", verified=True)
    assert (await client.get(url, headers=stranger.h)).status_code == 404


async def test_personal_model_with_training_reps_fits(client, patient):
    """A model carrying its standardised training reps (200 × 14) and a prior is accepted (LargeJSON)."""
    m = f.personal_model()
    feats = m["model"]["features"]
    m["model"]["train"] = {
        "z": [[0.123] * len(feats) for _ in range(200)],
        "y": [i % 2 for i in range(200)],
        "ids": [str(uuid.uuid4()) for _ in range(200)],
    }
    m["model"]["prior"] = {k: m["model"][k] for k in ("median", "mean", "std", "w")} | {"b": 0.0}
    m["model"]["alpha"] = 0.5
    r = await client.post(f"/api/v1/patients/{patient.id}/personal-models", headers=patient.h, json=m)
    assert r.status_code == 201, r.text


async def test_journal_mood_and_low_mood_alert(client, patient):
    """M13: a daily journal entry stores mood; three low-mood days in a row raise one gentle alert."""
    base = datetime.now(UTC) - timedelta(days=5)

    def entry(day: int, mood: int) -> dict:
        return {
            "id": str(uuid.uuid4()),
            "context": "daily",
            "mood": mood,
            "fatigue": 5,
            "recorded_at": (base + timedelta(days=day)).isoformat(),
        }

    out = await sync(client, patient, {"symptom_checks": [entry(0, 1), entry(1, 3), entry(2, 0)]})
    assert out["alerts_created"] == 0  # day 1 was fine
    out = await sync(client, patient, {"symptom_checks": [entry(3, 1)]})
    assert out["alerts_created"] == 0  # days 3, 2 low but day 1 fine
    out = await sync(client, patient, {"symptom_checks": [entry(4, 0)]})
    assert out["alerts_created"] == 1  # days 4, 3, 2 all low
    out = await sync(client, patient, {"symptom_checks": [entry(4, 1)]})
    assert out["alerts_created"] == 0  # one alert per day
    alerts = (await client.get(f"/api/v1/patients/{patient.id}/alerts", headers=patient.h)).json()
    assert [a["kind"] for a in alerts] == ["low_mood"]
    rows = (await client.get(f"/api/v1/patients/{patient.id}/symptoms", headers=patient.h)).json()
    assert {r["mood"] for r in rows} == {0, 1, 3}
    bad = {"id": str(uuid.uuid4()), "context": "daily", "mood": 5, "recorded_at": base.isoformat()}
    r = await client.post(
        f"/api/v1/patients/{patient.id}/sync", headers=patient.h, json={"symptom_checks": [bad]}
    )
    assert r.status_code == 422


async def test_weak_hand_assessment(client, patient):
    a = {
        "id": str(uuid.uuid4()),
        "kind": "weak_hand",
        "data": {"date": "2026-12-06", "chosen": ["cup"], "done": []},
        "summary_score": 0.5,
        "recorded_at": datetime.now(UTC).isoformat(),
    }
    await sync(client, patient, {"assessments": [a]})
    got = (
        await client.get(f"/api/v1/patients/{patient.id}/assessments?kind=weak_hand", headers=patient.h)
    ).json()
    assert got[0]["summary_score"] == 0.5


async def test_profile_extra_merges_keys(client, patient):
    """Onboarding, the AAC board and the therapist's reminders own different keys of profile.extra."""
    url = f"/api/v1/patients/{patient.id}/profile"
    assert (
        await client.patch(url, headers=patient.h, json={"extra": {"onboarded": True}})
    ).status_code == 200
    aac = {"aac": {"custom": [], "hidden": ["cold"]}}
    assert (await client.patch(url, headers=patient.h, json={"extra": aac})).status_code == 200
    extra = (await client.get(f"/api/v1/patients/{patient.id}", headers=patient.h)).json()["profile"]["extra"]
    assert extra == {"onboarded": True, "aac": {"custom": [], "hidden": ["cold"]}}
    await client.patch(url, headers=patient.h, json={"extra": {"aac": None}})
    extra = (await client.get(f"/api/v1/patients/{patient.id}", headers=patient.h)).json()["profile"]["extra"]
    assert extra == {"onboarded": True}
