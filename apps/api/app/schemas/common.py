"""Shared validated types. Metric validators reject non-finite numbers, absurd magnitudes and oversized blobs, so the
database only ever holds plausible derived metrics (never raw frames: no arrays of landmarks are accepted)."""

from __future__ import annotations

import json
import math
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints

EARLIEST = datetime(2020, 1, 1, tzinfo=UTC)
MAX_CLOCK_SKEW = timedelta(hours=24)
METRIC_ABS_MAX = 1e6


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def _plausible_time(v: datetime) -> datetime:
    if v < EARLIEST:
        raise ValueError("timestamp before 2020")
    if v > datetime.now(UTC) + MAX_CLOCK_SKEW:
        raise ValueError("timestamp in the future")
    return v


DeviceTime = Annotated[AwareDatetime, AfterValidator(_plausible_time)]
Slug = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{1,63}$")]
Key = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_.]{0,39}$")]
ShortText = Annotated[str, StringConstraints(max_length=200)]


def _finite(v: float) -> float:
    if not math.isfinite(v) or abs(v) > METRIC_ABS_MAX:
        raise ValueError("metric must be a finite number with |x| ≤ 1e6")
    return v


Metric = Annotated[float, AfterValidator(_finite)]
Unit = Annotated[float, Field(ge=0.0, le=1.0)]


def _metrics_dict(v: dict[str, float | None]) -> dict[str, float | None]:
    if len(v) > 64:
        raise ValueError("at most 64 metrics")
    return v


MetricDict = Annotated[dict[Key, Metric | None], AfterValidator(_metrics_dict)]


def _bounded_json(limit: int):
    def check(v: Any) -> Any:
        if len(json.dumps(v, allow_nan=False)) > limit:
            raise ValueError(f"object larger than {limit} bytes")
        return v

    return AfterValidator(check)


def _no_nan(v: Any) -> Any:
    try:
        json.dumps(v, allow_nan=False)
    except ValueError as e:
        raise ValueError("NaN/Infinity are not allowed") from e
    return v


SmallJSON = Annotated[dict[str, Any], AfterValidator(_no_nan), _bounded_json(4_096)]
MediumJSON = Annotated[dict[str, Any], AfterValidator(_no_nan), _bounded_json(32_768)]
LargeJSON = Annotated[dict[str, Any], AfterValidator(_no_nan), _bounded_json(131_072)]


class Page(BaseModel):
    next_cursor: str | None = None
