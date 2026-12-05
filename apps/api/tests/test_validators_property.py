"""Property-based checks of the metric validators: finite, bounded numbers pass; everything else is refused."""

import math

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from pydantic import ValidationError

from app.schemas.training import CalibrationIn, RepIn, SymptomCheckIn

KEY = st.from_regex(r"[a-z][a-z0-9_]{0,20}", fullmatch=True)
GOOD = st.floats(min_value=-1e6, max_value=1e6, allow_nan=False, allow_infinity=False)
BAD = st.one_of(
    st.just(math.nan),
    st.just(math.inf),
    st.just(-math.inf),
    st.floats(min_value=1e6, exclude_min=True, allow_infinity=False),
    st.floats(max_value=-1e6, exclude_max=True, allow_infinity=False),
)


def rep(**kw):
    d = dict(id="00000000-0000-4000-8000-000000000001", idx=0, outcome="rep", started_ms=0, ended_ms=10)
    d.update(kw)
    return d


@settings(max_examples=200, deadline=None)
@given(st.dictionaries(KEY, st.one_of(GOOD, st.none()), max_size=64), st.one_of(GOOD, st.none()))
def test_finite_metrics_are_accepted(features, peak):
    r = RepIn.model_validate(rep(features=features, peak=peak))
    assert r.features == features


@settings(max_examples=200, deadline=None)
@given(KEY, BAD)
def test_non_finite_or_huge_metrics_are_rejected(key, value):
    with pytest.raises(ValidationError):
        RepIn.model_validate(rep(features={key: value}))
    with pytest.raises(ValidationError):
        RepIn.model_validate(rep(peak=value))


@settings(max_examples=100, deadline=None)
@given(st.integers(0, 86_400_000), st.integers(0, 86_400_000))
def test_rep_time_order(a, b):
    if b >= a:
        assert RepIn.model_validate(rep(started_ms=a, ended_ms=b))
    else:
        with pytest.raises(ValidationError):
            RepIn.model_validate(rep(started_ms=a, ended_ms=b))


@settings(max_examples=100, deadline=None)
@given(st.integers(-50, 60), st.integers(-50, 60))
def test_pain_and_fatigue_scales(pain, fatigue):
    data = dict(
        id="00000000-0000-4000-8000-000000000002",
        context="daily",
        pain=pain,
        fatigue=fatigue,
        recorded_at="2026-12-01T10:00:00+07:00",
    )
    if 0 <= pain <= 10 and 0 <= fatigue <= 10:
        assert SymptomCheckIn.model_validate(data).pain == pain
    else:
        with pytest.raises(ValidationError):
            SymptomCheckIn.model_validate(data)


@settings(max_examples=100, deadline=None)
@given(GOOD, GOOD)
def test_calibration_range_order(lo, hi):
    data = dict(
        id="00000000-0000-4000-8000-000000000003",
        exercise_slug="open_hand",
        side="left",
        values={"lo": lo, "hi": hi},
        recorded_at="2026-12-01T10:00:00Z",
    )
    if hi > lo:
        assert CalibrationIn.model_validate(data)
    else:
        with pytest.raises(ValidationError):
            CalibrationIn.model_validate(data)
