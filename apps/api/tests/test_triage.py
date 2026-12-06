"""Therapist triage levels and reasons."""

import pytest

from app.services.triage import Signals, triage


@pytest.mark.parametrize(
    ("s", "level", "reasons"),
    [
        (Signals(urgent_alerts=1, days_since_last=0, practised_days_7=5), "red", ["urgent_alert"]),
        (Signals(max_pain_2d=8, days_since_last=0, practised_days_7=5), "red", ["pain_high"]),
        (Signals(days_since_last=4, practised_days_7=3), "amber", ["inactive"]),
        (Signals(days_since_last=None), "amber", ["never_practised"]),
        (Signals(days_since_last=1, practised_days_7=1), "amber", ["low_adherence"]),
        (Signals(days_since_last=0, practised_days_7=5, reps_7=50, reps_prev_7=100), "amber", ["drop"]),
        (Signals(days_since_last=0, practised_days_7=5, reps_7=100, reps_prev_7=100), "green", []),
    ],
)
def test_triage(s, level, reasons):
    assert triage(s) == (level, reasons)
