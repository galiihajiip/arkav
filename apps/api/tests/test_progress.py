"""M8 progress computation (pure): streak, calendar, weeks, first-vs-last week, achievements."""

from datetime import date, timedelta

from app.services.progress import AttemptRow, Inputs, compute

TODAY = date(2026, 12, 6)  # a Sunday


def row(
    days_ago: int, reps: int = 10, slug: str = "open_hand", module: str = "hand", rom: float | None = None
):
    return AttemptRow(TODAY - timedelta(days=days_ago), slug, module, reps, 1, 5.0, rom)


def test_empty():
    p = compute(Inputs(TODAY, []))
    assert p["streak"] == 0 and p["total_reps"] == 0 and len(p["calendar"]) == 35 and len(p["weeks"]) == 8
    assert not any(a["earned"] for a in p["achievements"])


def test_streak_counts_today_or_keeps_yesterday_alive():
    p = compute(Inputs(TODAY, [row(1), row(2), row(3), row(5)]))
    assert p["streak"] == 3 and p["longest_streak"] == 3
    p = compute(Inputs(TODAY, [row(0), row(1), row(2), row(3)]))
    assert p["streak"] == 4
    p = compute(Inputs(TODAY, [row(2), row(3)]))
    assert p["streak"] == 0


def test_calendar_weeks_and_adherence():
    p = compute(
        Inputs(
            TODAY,
            [row(0, 5), row(0, 5), row(1), row(9, slug="speech_vowel", module="speech")],
            days_per_week=5,
        )
    )
    assert p["calendar"][-1] == {"day": TODAY.isoformat(), "practised": True, "reps": 10, "sessions": 0}
    this = p["weeks"][-1]
    assert this["week_start"] == "2026-11-30" and this["practised_days"] == 2 and this["planned_days"] == 5
    assert this["modules"] == {"hand": 20}
    assert p["weeks"][-2]["modules"] == {"speech": 10}


def test_first_week_vs_last_week_and_achievements():
    rows = [row(40, 4, rom=0.4), row(39, 6, rom=0.5)] + [row(k, 12, rom=0.8) for k in range(0, 3)]
    rows += [
        row(20, 30),
        row(21, 30, slug="speech_vowel", module="speech"),
        row(22, 30, slug="cog_stroop", module="cognition"),
    ]
    p = compute(Inputs(TODAY, rows))
    c = next(x for x in p["compare"] if x["exercise_slug"] == "open_hand")
    assert c["first_reps"] == 5 and c["last_reps"] == 12 and c["first_rom"] == 0.45 and c["last_rom"] == 0.8
    got = {a["id"] for a in p["achievements"] if a["earned"]}
    assert {"first_session", "streak_3", "reps_100", "modules_3", "comeback"} <= got
    assert "streak_7" not in got and "reps_1000" not in got
