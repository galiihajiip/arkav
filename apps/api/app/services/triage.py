"""Therapist triage (Block 14): who needs attention first, and why, from a few explainable signals.

red    an open urgent alert (red flag, BE-FAST), or pain ≥ 7 reported in the last 2 days
amber  an open warning alert, no practice for ≥ 3 days, practice on < half the planned days this week, or repetitions
       down ≥ 40% against the week before
green  otherwise
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Signals:
    urgent_alerts: int = 0
    warning_alerts: int = 0
    days_since_last: int | None = None  # None: never practised
    practised_days_7: int = 0
    planned_days_7: int = 5
    reps_7: int = 0
    reps_prev_7: int = 0
    max_pain_2d: int | None = None


def triage(s: Signals) -> tuple[str, list[str]]:
    red, amber = [], []
    if s.urgent_alerts:
        red.append("urgent_alert")
    if s.max_pain_2d is not None and s.max_pain_2d >= 7:
        red.append("pain_high")
    if s.warning_alerts:
        amber.append("warning_alert")
    if s.days_since_last is None or s.days_since_last >= 3:
        amber.append("inactive" if s.days_since_last is not None else "never_practised")
    if s.planned_days_7 and s.practised_days_7 / s.planned_days_7 < 0.5 and s.days_since_last is not None:
        amber.append("low_adherence")
    if s.reps_prev_7 >= 20 and s.reps_7 <= 0.6 * s.reps_prev_7:
        amber.append("drop")
    if red:
        return "red", red + amber
    return ("amber", amber) if amber else ("green", [])
