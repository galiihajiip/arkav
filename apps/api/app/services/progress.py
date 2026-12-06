"""M8 progress (Block 14): one computation for every role's view of a patient's practice.

- streak (WIB days in a row, today counts once practised; yesterday keeps it alive until today ends);
- adherence calendar (last 35 days) and per-week adherence against the prescribed days per week;
- weekly repetitions per module (last 8 ISO weeks) for trend cards and charts;
- "first week vs this week" per exercise (mean repetitions per attempt, mean range where recorded);
- achievements that reward effort (practice, streaks, coming back), never scores.

`compute()` is pure (tests/test_progress.py); `load()` reads the database.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ExerciseAttempt, Programme, TrainingSession
from app.services.catalog import bundled

WIB = timedelta(hours=7)


@dataclass(frozen=True)
class AttemptRow:
    day: date  # WIB
    slug: str
    module: str
    reps: int
    partial: int
    minutes: float
    rom: float | None = None


@dataclass
class Inputs:
    today: date
    attempts: list[AttemptRow]
    days_per_week: int = 5
    sessions_by_day: dict[date, int] = field(default_factory=dict)


ACHIEVEMENTS = [
    # id, test
    "first_session",
    "streak_3",
    "streak_7",
    "streak_14",
    "reps_100",
    "reps_500",
    "reps_1000",
    "modules_3",
    "week_complete",
    "comeback",
]


def _streak(days: set[date], today: date) -> int:
    d = today if today in days else today - timedelta(days=1)
    n = 0
    while d in days:
        n += 1
        d -= timedelta(days=1)
    return n


def _longest_streak(days: set[date]) -> tuple[int, date | None]:
    best, best_end, run, prev = 0, None, 0, None
    for d in sorted(days):
        run = run + 1 if prev and (d - prev).days == 1 else 1
        if run > best:
            best, best_end = run, d
        prev = d
    return best, best_end


def _week_start(d: date) -> date:
    return d - timedelta(days=d.weekday())


def compute(x: Inputs) -> dict[str, Any]:
    days_reps: dict[date, int] = defaultdict(int)
    for a in x.attempts:
        days_reps[a.day] += a.reps
    days = set(days_reps)
    total = sum(a.reps for a in x.attempts)
    first = min(days) if days else None

    # Calendar: last 35 days, oldest first.
    cal = []
    for k in range(34, -1, -1):
        d = x.today - timedelta(days=k)
        cal.append(
            {
                "day": d.isoformat(),
                "practised": d in days,
                "reps": days_reps.get(d, 0),
                "sessions": x.sessions_by_day.get(d, 0),
            }
        )
    # Weeks (Monday start): last 8, practice days vs prescribed days per week, reps per module.
    weeks = []
    this_week = _week_start(x.today)
    for k in range(7, -1, -1):
        ws = this_week - timedelta(weeks=k)
        we = ws + timedelta(days=7)
        mods: dict[str, int] = defaultdict(int)
        for a in x.attempts:
            if ws <= a.day < we:
                mods[a.module] += a.reps
        practised = len({d for d in days if ws <= d < we})
        planned = x.days_per_week if k else min(x.days_per_week, (x.today - ws).days + 1)
        weeks.append(
            {
                "week_start": ws.isoformat(),
                "practised_days": practised,
                "planned_days": planned,
                "adherence": round(min(1.0, practised / planned), 3) if planned else None,
                "reps": sum(mods.values()),
                "modules": dict(mods),
            }
        )
    # First week vs the last 7 days, per exercise.
    compare = []
    if first:
        fw_end = first + timedelta(days=7)
        lw_start = x.today - timedelta(days=6)
        by: dict[str, dict[str, list[AttemptRow]]] = defaultdict(lambda: {"first": [], "last": []})
        for a in x.attempts:
            if a.day < fw_end:
                by[a.slug]["first"].append(a)
            if a.day >= lw_start:
                by[a.slug]["last"].append(a)
        for slug, v in sorted(by.items()):
            if not v["first"] or not v["last"]:
                continue

            def mean(rows: list[AttemptRow], attr: str) -> float | None:
                vals = [getattr(r, attr) for r in rows if getattr(r, attr) is not None]
                return round(sum(vals) / len(vals), 3) if vals else None

            compare.append(
                {
                    "exercise_slug": slug,
                    "module": v["first"][0].module,
                    "first_reps": mean(v["first"], "reps"),
                    "last_reps": mean(v["last"], "reps"),
                    "first_rom": mean(v["first"], "rom"),
                    "last_rom": mean(v["last"], "rom"),
                    "same_period": first >= lw_start,
                }
            )
    # Achievements (effort only).
    streak = _streak(days, x.today)
    longest, longest_end = _longest_streak(days)
    earned: dict[str, str | None] = {}
    if first:
        earned["first_session"] = first.isoformat()
    for n in (3, 7, 14):
        if longest >= n:
            earned[f"streak_{n}"] = longest_end.isoformat() if longest_end else None
    running = 0
    for d in sorted(days):
        before = running
        running += days_reps[d]
        for n in (100, 500, 1000):
            if before < n <= running:
                earned[f"reps_{n}"] = d.isoformat()
    mods_seen: dict[str, date] = {}
    for a in sorted(x.attempts, key=lambda a: a.day):
        mods_seen.setdefault(a.module, a.day)
    if len(mods_seen) >= 3:
        earned["modules_3"] = sorted(mods_seen.values())[2].isoformat()
    for w in weeks[:-1]:
        if w["planned_days"] and w["practised_days"] >= w["planned_days"]:
            earned["week_complete"] = w["week_start"]
    sd = sorted(days)
    for a, b in zip(sd, sd[1:], strict=False):
        if (b - a).days >= 5:
            earned["comeback"] = b.isoformat()
    return {
        "today": x.today.isoformat(),
        "streak": streak,
        "longest_streak": longest,
        "total_reps": total,
        "active_days": len(days),
        "first_day": first.isoformat() if first else None,
        "calendar": cal,
        "weeks": weeks,
        "compare": compare,
        "achievements": [{"id": a, "earned_on": earned.get(a), "earned": a in earned} for a in ACHIEVEMENTS],
    }


def _modules() -> dict[str, str]:
    m: dict[str, str] = {}
    for e in bundled():
        m[e["slug"]] = e.get("module") or "hand"
    return m


async def load(db: AsyncSession, patient_id: uuid.UUID, today: date | None = None) -> dict[str, Any]:
    today = today or (datetime.now(UTC) + WIB).date()
    mods = _modules()
    rows = (
        await db.execute(
            select(TrainingSession.started_at, TrainingSession.id, ExerciseAttempt)
            .join(ExerciseAttempt, ExerciseAttempt.session_id == TrainingSession.id)
            .where(TrainingSession.patient_id == patient_id)
        )
    ).all()
    attempts, sess = [], defaultdict(set)
    for started, sid, a in rows:
        d = (started + WIB).date()
        sess[d].add(sid)
        dur = ((a.ended_at - a.started_at).total_seconds() / 60) if a.ended_at else 0.0
        rom = a.summary.get("rom_mean") if isinstance(a.summary, dict) else None
        attempts.append(
            AttemptRow(
                d,
                a.exercise_slug,
                mods.get(a.exercise_slug, _guess(a.exercise_slug)),
                a.reps_completed,
                a.reps_partial,
                round(dur, 2),
                float(rom) if isinstance(rom, int | float) else None,
            )
        )
    prog = (
        await db.execute(
            select(Programme)
            .where(Programme.patient_id == patient_id)
            .order_by(Programme.version.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    dpw = max((int(i.get("days_per_week", 5)) for i in prog.items), default=5) if prog else 5
    return compute(Inputs(today, attempts, dpw, {d: len(s) for d, s in sess.items()}))


def _guess(slug: str) -> str:
    for prefix, mod in (
        ("game_", "hand"),
        ("speech", "speech"),
        ("cog", "cognition"),
        ("face", "face"),
        ("mirror", "mirror"),
        ("aot", "mirror"),
        ("adl", "adl"),
        ("ft_", "hand"),
        ("phone_", "upper_limb"),
    ):
        if slug.startswith(prefix):
            return mod
    return "hand"
