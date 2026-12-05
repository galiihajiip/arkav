"""M7 adaptive programme: today's dose for each prescribed exercise, by explainable rules (ADR-0017).

The therapist's prescription is a hard ceiling: the engine never goes above the prescribed level, sets or repetitions;
it only steps *down* when practice was hard, painful or tiring, and steps back *up* towards the prescription when the
patient has done well several days running. Every decision carries a reason key and its numbers, rendered by the
client in Indonesian or English (e.g. "Naik ke level 2 karena 3 hari berturut-turut 10 repetisi tercapai").

Pure: `decide()` takes plain data, so the decision table is unit-tested without a database
(tests/test_adaptive.py). `services/plan.py` loads the data and stores one decision per exercise per day.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

PAIN_STOP = 7  # 0–10: rest today
FATIGUE_LIGHTER = 7  # 0–10: lighter today
PAIN_RISING = 5  # mean post-session pain over the last 3 sessions
STRUGGLE = 0.5  # completion below this on the last 2 practice days → step down
GOOD = 1.0  # completion at/above this…
GOOD_PARTIAL = 0.3  # …with at most this share of partial attempts…
GOOD_DAYS = 3  # …on this many consecutive practice days → step up
GOOD_QUALITY = 0.6  # personal-model mean probability, when the exercise has a model
LOW_ADHERENCE = 0.5  # share of planned days practised in the last 7 days
REP_STEP = 2
MIN_REPS = 3


@dataclass(frozen=True)
class Dose:
    level: int
    sets: int
    reps: int

    def as_dict(self) -> dict[str, int]:
        return {"level": self.level, "sets": self.sets, "reps": self.reps}


@dataclass(frozen=True)
class Day:
    """One practice day of this exercise (all attempts of the day together)."""

    day: date
    target_reps: int  # the dose that day (reps × sets)
    reps_completed: int
    reps_partial: int = 0
    quality: float | None = None  # mean personal-model probability of a well-done rep, if any


@dataclass(frozen=True)
class Inputs:
    prescribed: Dose
    yesterday: Dose | None  # the dose given last time (None: first time)
    days: list[Day]  # practice days, newest first
    pain_today: int | None = None
    fatigue_today: int | None = None
    red_flag_today: bool = False
    pain_recent: list[int] = field(default_factory=list)  # post-session pain, newest first
    planned_days_7: int = 5
    practised_days_7: int | None = None  # None: unknown (no adherence rule)


@dataclass(frozen=True)
class Decision:
    action: str  # start | progress | hold | regress | rest
    dose: Dose
    reason: str  # i18n key suffix: coach.reason.<reason>
    params: dict[str, int | float | str]
    rule: str  # the decision-table row, for the therapist and the tests


def _completion(d: Day) -> float:
    return d.reps_completed / d.target_reps if d.target_reps > 0 else 0.0


def step_down(d: Dose) -> Dose:
    """One step easier: fewer repetitions first, then a lower level."""
    if d.reps - REP_STEP >= MIN_REPS:
        return Dose(d.level, d.sets, d.reps - REP_STEP)
    if d.level > 1:
        return Dose(d.level - 1, d.sets, d.reps)
    return Dose(d.level, max(1, d.sets - 1), max(MIN_REPS, d.reps))


def step_up(d: Dose, ceiling: Dose) -> Dose:
    """One step harder, never past the prescription: repetitions first, then sets, then level."""
    if d.reps < ceiling.reps:
        return Dose(d.level, d.sets, min(ceiling.reps, d.reps + REP_STEP))
    if d.sets < ceiling.sets:
        return Dose(d.level, d.sets + 1, d.reps)
    if d.level < ceiling.level:
        return Dose(d.level + 1, d.sets, d.reps)
    return d


def clamp(d: Dose, ceiling: Dose) -> Dose:
    return Dose(min(d.level, ceiling.level), min(d.sets, ceiling.sets), min(d.reps, ceiling.reps))


def lighter(d: Dose, factor: float = 0.6) -> Dose:
    return Dose(d.level, d.sets, max(MIN_REPS, round(d.reps * factor)))


def decide(x: Inputs) -> Decision:
    """The decision table. Rows are checked in order; the first match decides."""
    ceiling = x.prescribed
    # A prescription can be lowered by the therapist at any time: yesterday's dose never exceeds today's limits.
    base = clamp(x.yesterday, ceiling) if x.yesterday else ceiling
    recent = x.days[:GOOD_DAYS]

    # R1 Safety first: a red flag or strong pain today → no practice, contact a professional.
    if x.red_flag_today or (x.pain_today is not None and x.pain_today >= PAIN_STOP):
        return Decision("rest", Dose(base.level, 0, 0), "pain_high", {"pain": x.pain_today or 0}, "R1")
    # R2 Very tired today (journal / check-in) → lighter, same level.
    if x.fatigue_today is not None and x.fatigue_today >= FATIGUE_LIGHTER:
        d = lighter(base)
        return Decision("regress", d, "fatigue_high", {"fatigue": x.fatigue_today, "reps": d.reps}, "R2")
    # R3 The last two practice days were hard (less than half done) → one step easier.
    if len(x.days) >= 2 and all(_completion(d) < STRUGGLE for d in x.days[:2]):
        d = step_down(base)
        pct = round(100 * max(_completion(dd) for dd in x.days[:2]))
        return Decision(
            "regress", d, "struggled", {"days": 2, "pct": pct, "reps": d.reps, "level": d.level}, "R3"
        )
    # R4 Pain after practice is rising → one step easier.
    if len(x.pain_recent) >= 3 and sum(x.pain_recent[:3]) / 3 >= PAIN_RISING:
        d = step_down(base)
        return Decision("regress", d, "pain_rising", {"pain": round(sum(x.pain_recent[:3]) / 3, 1)}, "R4")
    # R5 Consistently good (target reached, few partials, good quality where a personal model exists) → step up.
    if len(recent) >= GOOD_DAYS and all(
        _completion(d) >= GOOD
        and (d.reps_partial / max(1, d.reps_completed + d.reps_partial)) <= GOOD_PARTIAL
        and (d.quality is None or d.quality >= GOOD_QUALITY)
        for d in recent
    ):
        up = step_up(base, ceiling)
        if up == base:
            return Decision("hold", base, "at_prescription", {"days": GOOD_DAYS, **base.as_dict()}, "R5b")
        what = "level" if up.level > base.level else "sets" if up.sets > base.sets else "reps"
        return Decision(
            "progress",
            up,
            f"progress_{what}",
            {"days": GOOD_DAYS, "reps": base.reps, "level": up.level, "sets": up.sets, "to_reps": up.reps},
            "R5",
        )
    # R6 Practised on fewer than half of the planned days → keep the dose, encourage a short daily session.
    if (
        x.practised_days_7 is not None
        and x.planned_days_7 > 0
        and x.practised_days_7 / x.planned_days_7 < LOW_ADHERENCE
        and x.days
    ):
        return Decision(
            "hold",
            base,
            "low_adherence",
            {"done": x.practised_days_7, "planned": x.planned_days_7},
            "R6",
        )
    # R7 First time: start one step below the prescription, so the first session feels achievable.
    if not x.days and x.yesterday is None:
        d = step_down(ceiling) if ceiling.reps > MIN_REPS else ceiling
        return Decision("start", d, "start", {"reps": d.reps, "level": d.level}, "R7")
    # R8 Otherwise keep going as before.
    return Decision("hold", base, "steady", base.as_dict(), "R8")
