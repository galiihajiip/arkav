"""M7 adaptive programme: the decision table, row by row (pure, no database)."""

from datetime import date, timedelta

import pytest

from app.services.adaptive import Day, Dose, Inputs, decide, step_down, step_up

RX = Dose(level=2, sets=2, reps=10)
D0 = date(2026, 12, 6)


def days(*completions: float, partial: int = 0, quality: float | None = None, target: int = 20) -> list[Day]:
    return [
        Day(D0 - timedelta(days=i + 1), target, round(c * target), partial, quality)
        for i, c in enumerate(completions)
    ]


@pytest.mark.parametrize(
    ("inputs", "action", "rule", "dose"),
    [
        # R1 safety: pain ≥ 7 or a red flag → rest, whatever else happened
        (Inputs(RX, RX, days(1, 1, 1), pain_today=8), "rest", "R1", Dose(2, 0, 0)),
        (Inputs(RX, RX, days(1, 1, 1), red_flag_today=True), "rest", "R1", Dose(2, 0, 0)),
        # R2 very tired → 60% of the repetitions, same level
        (Inputs(RX, RX, days(1, 1, 1), fatigue_today=8), "regress", "R2", Dose(2, 2, 6)),
        # R3 two hard days → one step easier (reps first)
        (Inputs(RX, RX, days(0.3, 0.4, 1)), "regress", "R3", Dose(2, 2, 8)),
        # R3 at the minimum repetitions → level down
        (Inputs(RX, Dose(2, 2, 4), days(0.2, 0.2)), "regress", "R3", Dose(1, 2, 4)),
        # R4 rising pain after practice
        (Inputs(RX, RX, days(1, 0.9), pain_recent=[5, 6, 5]), "regress", "R4", Dose(2, 2, 8)),
        # R5 three good days → reps up towards the prescription …
        (Inputs(RX, Dose(2, 2, 6), days(1, 1, 1)), "progress", "R5", Dose(2, 2, 8)),
        # … then sets, then level, never past the prescription
        (Inputs(RX, Dose(2, 1, 10), days(1, 1, 1)), "progress", "R5", Dose(2, 2, 10)),
        (Inputs(RX, Dose(1, 2, 10), days(1, 1, 1)), "progress", "R5", Dose(2, 2, 10)),
        (Inputs(RX, RX, days(1, 1, 1)), "hold", "R5b", RX),
        # R5 not met: many partial attempts, or a personal model that says quality is low
        (Inputs(RX, Dose(2, 2, 6), days(1, 1, 1, partial=10)), "hold", "R8", Dose(2, 2, 6)),
        (Inputs(RX, Dose(2, 2, 6), days(1, 1, 1, quality=0.4)), "hold", "R8", Dose(2, 2, 6)),
        # R6 low adherence → hold and encourage
        (
            Inputs(RX, Dose(2, 2, 6), days(1, 0.8), planned_days_7=5, practised_days_7=2),
            "hold",
            "R6",
            Dose(2, 2, 6),
        ),
        # R7 first time → one step below the prescription
        (Inputs(RX, None, []), "start", "R7", Dose(2, 2, 8)),
        # R8 nothing special
        (Inputs(RX, Dose(2, 2, 8), days(0.9, 1)), "hold", "R8", Dose(2, 2, 8)),
        # A therapist lowering the prescription caps yesterday's dose immediately
        (Inputs(Dose(1, 1, 6), Dose(2, 2, 10), days(0.9, 1)), "hold", "R8", Dose(1, 1, 6)),
    ],
)
def test_decision_table(inputs, action, rule, dose):
    d = decide(inputs)
    assert (d.action, d.rule, d.dose) == (action, rule, dose)
    assert d.reason and isinstance(d.params, dict)


def test_never_exceeds_the_prescription():
    """Whatever the history, the dose stays within the therapist's limits (property over a grid)."""
    for lvl in (1, 2, 3):
        for reps in (3, 6, 10, 15):
            rx = Dose(lvl, 2, reps)
            for y in (None, Dose(3, 3, 20), Dose(1, 1, 3)):
                for comp in ((1, 1, 1), (0.2, 0.3), (0.9,), ()):
                    d = decide(Inputs(rx, y, days(*comp))).dose
                    assert d.level <= rx.level and d.sets <= rx.sets and d.reps <= rx.reps


def test_steps():
    assert step_down(Dose(1, 2, 3)) == Dose(1, 1, 3)
    assert step_up(Dose(1, 1, 3), Dose(1, 1, 3)) == Dose(1, 1, 3)


def test_reason_params_carry_the_numbers_for_the_sentence():
    d = decide(Inputs(RX, Dose(1, 2, 10), days(1, 1, 1)))
    assert d.reason == "progress_level" and d.params["level"] == 2 and d.params["days"] == 3
