"""Seed reference data (exercise catalog) and, optionally, SYNTHETIC demo accounts.

    python -m app.seed            # catalog only (idempotent; runs on every API start)
    python -m app.seed --demo     # + demo therapist, caregiver, patients with 3 weeks of synthetic practice

All demo users have is_synthetic=true, names prefixed "Demo", and emails under demo.example.com (RFC 2606 reserved domain).
Password for every demo account: regain-demo-2026 (local demos only; never deploy demo data publicly).
"""

from __future__ import annotations

import argparse
import asyncio
import math
import random
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app import db as dbmod
from app.core.security import hash_password
from app.models import CareLink, ClinicalNote, Consent, PatientProfile, Programme, User
from app.models.enums import AffectedSide, ConsentKind, LinkRelation, LinkStatus, Role
from app.schemas.training import AttemptIn, CalibrationIn, RepIn, SessionIn, SymptomCheckIn, SyncIn
from app.services import sync
from app.services.catalog import seed_catalog

DEMO_PASSWORD = "regain-demo-2026"
NS = uuid.UUID("5e3d1a7e-0000-4000-8000-000000000000")  # deterministic ids → re-running the seed is a no-op


def did(*parts) -> uuid.UUID:
    return uuid.uuid5(NS, ":".join(map(str, parts)))


DEMO = [
    dict(
        key="therapist",
        role=Role.therapist,
        name="Demo Terapis Rina",
        email="terapis@demo.example.com",
        verified=True,
    ),
    dict(key="caregiver", role=Role.caregiver, name="Demo Keluarga Sari", email="keluarga@demo.example.com"),
    dict(
        key="patient1",
        role=Role.patient,
        name="Demo Pak Budi",
        email="budi@demo.example.com",
        side=AffectedSide.right,
        impairments=["hand", "upper_limb", "speech"],
        birth_year=1958,
    ),
    dict(
        key="patient2",
        role=Role.patient,
        name="Demo Bu Wati",
        email="wati@demo.example.com",
        side=AffectedSide.left,
        impairments=["hand", "face"],
        birth_year=1962,
    ),
    dict(key="admin", role=Role.admin, name="Demo Admin", email="admin@demo.example.com", verified=True),
]


async def _user(db, spec, pw_hash) -> User:
    u = await db.get(User, did("user", spec["key"]))
    if u:
        if spec["role"] == Role.patient:
            # Demo patients have finished onboarding (older seeds forgot this, so every demo login started at step 1).
            prof = await db.get(PatientProfile, u.id)
            if prof is not None and not (prof.extra or {}).get("onboarded"):
                prof.extra = {**(prof.extra or {}), "onboarded": True}
                await db.flush()
        return u
    u = User(
        id=did("user", spec["key"]),
        role=spec["role"],
        display_name=spec["name"],
        email=spec["email"],
        password_hash=pw_hash,
        verified=spec.get("verified", False),
        is_synthetic=True,
        preferences={"lang": "id", "text_scale": 1.2, "theme": "system", "voice": True},
    )
    db.add(u)
    await db.flush()  # no ORM relationship: insert the user before its profile
    if spec["role"] == Role.patient:
        db.add(
            PatientProfile(
                user_id=u.id,
                affected_side=spec["side"],
                impairments=spec["impairments"],
                birth_year=spec["birth_year"],
                stroke_date=date(2026, 8, 20),
                extra={"onboarded": True},
            )
        )
    await db.flush()
    return u


def _sessions(patient_key: str, side: str, today: date, rng: random.Random) -> SyncIn:
    """Three weeks of plausible practice: ~5 days/week, slowly improving range, a few partial reps."""
    sessions, cals, symptoms = [], [], []
    for ex in ("open_hand", "lift_wrist", "extend_elbow"):
        cals.append(
            CalibrationIn(
                id=did(patient_key, "cal", ex),
                exercise_slug=ex,
                side=side,
                framing="close_up",
                values={"lo": 0.18, "hi": 0.62},
                recorded_at=datetime.combine(today - timedelta(days=21), datetime.min.time(), UTC)
                + timedelta(hours=2),
            )
        )
    for day in range(21, 0, -1):
        d = today - timedelta(days=day)
        if rng.random() < 0.28:
            continue
        start = datetime.combine(d, datetime.min.time(), UTC) + timedelta(hours=1 + rng.random() * 3)
        progress = (21 - day) / 21
        attempts = []
        t = start
        for ex in ("open_hand", "lift_wrist", "extend_elbow"):
            n = 10
            reps = []
            ms = 0
            for i in range(n):
                partial = rng.random() < 0.25 * (1 - progress)
                dur = int(1800 + rng.random() * 900)
                peak = round(
                    min(1.2, 0.7 + 0.25 * progress + rng.gauss(0, 0.06)) * (0.7 if partial else 1), 3
                )
                reps.append(
                    RepIn(
                        id=did(patient_key, d, ex, i),
                        idx=i,
                        outcome="partial" if partial else "rep",
                        started_ms=ms,
                        ended_ms=ms + dur,
                        peak=peak,
                        features={
                            "range": round(peak * 0.9, 3),
                            "duration_s": dur / 1000,
                            "smooth": round(0.6 + 0.3 * progress + rng.gauss(0, 0.05), 3),
                        },
                        personal_score=round(1 / (1 + math.exp(-6 * (peak - 0.75))), 3),
                    )
                )
                ms += dur + 400
            done = sum(r.outcome == "rep" for r in reps)
            attempts.append(
                AttemptIn(
                    id=did(patient_key, d, ex),
                    exercise_slug=ex,
                    exercise_version=1,
                    side=side,
                    framing="close_up",
                    started_at=t,
                    ended_at=t + timedelta(milliseconds=ms),
                    calibration_id=did(patient_key, "cal", ex),
                    reps_completed=done,
                    reps_partial=n - done,
                    reps=reps,
                )
            )
            t += timedelta(milliseconds=ms + 30_000)
        sessions.append(
            SessionIn(
                id=did(patient_key, "session", d),
                started_at=start,
                ended_at=t,
                client_updated_at=t,
                programme_version=1,
                device={"platform": "Android", "browser": "Chrome", "delegate": "GPU", "fps": 24},
                model_versions={"tasks_vision": "1.3.0", "hand": "float16/1"},
                attempts=attempts,
            )
        )
        symptoms.append(
            SymptomCheckIn(
                id=did(patient_key, "sym", d),
                context="post_session",
                pain=max(0, min(10, round(3 - 2 * progress + rng.gauss(0, 1)))),
                fatigue=max(0, min(10, round(4 + rng.gauss(0, 1.2)))),
                recorded_at=t,
            )
        )
    return SyncIn(sessions=sessions, calibrations=cals, symptom_checks=symptoms)


MULTI_MODULE = [  # Budi's current programme (version 2): one plan across the modules, as in the pitch story
    ("open_hand", 2, 10, {}),
    ("lift_wrist", 2, 10, {}),
    ("extend_elbow", 2, 8, {"amplify": 1.5}),
    ("face_smile", 1, 8, {}),
    ("speech_phrase", 1, 3, {}),
    ("cog_visual_search", 1, 4, {}),
    ("mirror_open_hand", 1, 8, {}),
]


async def _demo_story(db, key: str, p: User, therapist: User, today: date) -> None:
    """Pitch story on top of the practice history (idempotent, synthetic, relative to today):
    Budi has a multi-module programme, emergency details, a therapist note and a mood journal; Wati reported strong
    pain yesterday, so she is at the top of the therapist's triage list."""
    from app.models import SymptomCheck

    prof = await db.get(PatientProfile, p.id)
    if key == "patient1":
        if await db.get(Programme, did("programme", key, 2)) is None:
            side = prof.affected_side.value if prof else "right"
            db.add(
                Programme(
                    id=did("programme", key, 2),
                    patient_id=p.id,
                    version=2,
                    created_by=therapist.id,
                    notes="Program contoh (sintetis): tangan, lengan, wajah, bicara, otak, cermin.",
                    items=[
                        {
                            "exercise_slug": ex,
                            "side": "none" if ex.startswith(("speech_", "cog_")) else side,
                            "level": 2,
                            "sets": sets,
                            "reps": reps,
                            "rest_sec": 30,
                            "days_per_week": 5,
                            "note": None,
                            **extra,
                        }
                        for ex, sets, reps, extra in MULTI_MODULE
                    ],
                )
            )
        if prof is not None and "emergency" not in (prof.extra or {}):
            prof.extra = {
                **(prof.extra or {}),
                "emergency": {
                    "family_name": "Sari (anak)",
                    "family_phone": "0812 0000 0000",
                    "address": "Jl. Contoh No. 1, Bandung",
                    "blood_thinner": "yes",
                    "notes": "Data contoh (sintetis).",
                },
            }
        if prof is not None and not prof.birth_year:
            prof.birth_year = 1961
        if await db.get(ClinicalNote, did("note", key, 1)) is None:
            db.add(
                ClinicalNote(
                    id=did("note", key, 1),
                    patient_id=p.id,
                    author_id=therapist.id,
                    body="Jangkauan siku membaik. Lanjutkan bantuan gerakan 1,5× minggu ini, lalu dikurangi.",
                )
            )
        await db.commit()
        journal = []
        for day, (mood, fatigue, pain) in enumerate(
            [(3, 3, 2), (2, 5, 3), (3, 3, 2), (4, 3, 1), (3, 5, 2), (3, 3, 2), (4, 0, 1)]
        ):
            when = datetime.combine(today - timedelta(days=7 - day), datetime.min.time(), UTC) + timedelta(
                hours=12
            )
            journal.append(
                SymptomCheckIn(
                    id=did(key, "journal", when.date()),
                    context="daily",
                    mood=mood,
                    fatigue=fatigue,
                    pain=pain,
                    recorded_at=when,
                )
            )
        await sync.run(db, p.id, p.id, SyncIn(symptom_checks=journal))
    else:
        yesterday = datetime.combine(today - timedelta(days=1), datetime.min.time(), UTC) + timedelta(
            hours=10
        )
        sid = did(key, "pain", yesterday.date())
        if await db.get(SymptomCheck, sid) is None:
            await sync.run(
                db,
                p.id,
                p.id,
                SyncIn(
                    symptom_checks=[
                        SymptomCheckIn(
                            id=sid, context="post_session", pain=8, fatigue=6, recorded_at=yesterday
                        )
                    ]
                ),
            )


async def seed_demo(db) -> None:
    pw = await hash_password(DEMO_PASSWORD)
    users = {s["key"]: await _user(db, s, pw) for s in DEMO}
    therapist, caregiver = users["therapist"], users["caregiver"]
    today = datetime.now(UTC).date()
    for idx, key in enumerate(("patient1", "patient2")):
        p = users[key]
        spec = next(s for s in DEMO if s["key"] == key)
        if (await db.execute(select(Consent.id).where(Consent.patient_id == p.id).limit(1))).first() is None:
            for kind in (ConsentKind.cloud_sync, ConsentKind.caregiver_alerts):
                db.add(
                    Consent(patient_id=p.id, kind=kind, granted=True, policy_version="2026-12", actor_id=p.id)
                )
        for member, rel in ((therapist, LinkRelation.therapist), (caregiver, LinkRelation.caregiver)):
            if idx == 1 and rel == LinkRelation.caregiver:
                continue
            lid = did("link", key, rel.value)
            if await db.get(CareLink, lid) is None:
                db.add(
                    CareLink(
                        id=lid,
                        patient_id=p.id,
                        member_id=member.id,
                        relation=rel,
                        status=LinkStatus.active,
                        accepted_at=datetime.now(UTC),
                    )
                )
        if await db.get(Programme, did("programme", key, 1)) is None:
            db.add(
                Programme(
                    id=did("programme", key, 1),
                    patient_id=p.id,
                    version=1,
                    created_by=therapist.id,
                    notes="Program contoh (sintetis).",
                    items=[
                        {
                            "exercise_slug": ex,
                            "exercise_version": 1,
                            "side": spec["side"].value,
                            "level": 2,
                            "sets": 2,
                            "reps": 10,
                            "rest_sec": 30,
                            "days_per_week": 5,
                            "note": None,
                        }
                        for ex in ("open_hand", "lift_wrist", "extend_elbow")
                    ],
                )
            )
        await db.commit()
        await sync.run(db, p.id, p.id, _sessions(key, spec["side"].value, today, random.Random(idx + 7)))
        await _demo_story(db, key, p, therapist, today)


async def main(demo: bool) -> None:
    async for db in dbmod.get_session():
        n = await seed_catalog(db)
        print(f"catalog: {n} new exercise versions")
        if demo:
            await seed_demo(db)
            print(
                "demo: synthetic therapist, caregiver, admin and 2 patients ready (password in app/seed.py)"
            )
    await dbmod.dispose()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", action="store_true")
    from app.config import get_settings

    asyncio.run(main(ap.parse_args().demo or get_settings().seed_demo))
