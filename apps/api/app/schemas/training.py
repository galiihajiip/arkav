"""Offline-sync payloads and read models for recorded practice (ADR-0009)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from app.models.enums import (
    AssessmentKind,
    CalibrationKind,
    RepLabel,
    Side,
    SymptomContext,
)
from app.schemas.common import (
    DeviceTime,
    LargeJSON,
    MediumJSON,
    Metric,
    MetricDict,
    Out,
    ShortText,
    Slug,
    SmallJSON,
    Strict,
    Unit,
)

RedFlag = Literal[
    "chest_pain",
    "sudden_headache",
    "new_weakness",
    "face_droop",
    "speech_trouble",
    "vision_loss",
    "dizziness",
    "fainting",
    "shortness_of_breath",
    "fall",
]
QualityFlag = Literal[
    "no_hand",
    "no_body",
    "low_visibility",
    "out_of_frame",
    "too_dark",
    "multi_person",
    "too_fast",
    "compensation_trunk",
    "compensation_shoulder",
    "tracking_gap",
    "low_fps",
]


class DeviceInfo(Strict):
    platform: str | None = Field(None, max_length=60)
    browser: str | None = Field(None, max_length=60)
    delegate: Literal["GPU", "CPU"] | None = None
    fps: float | None = Field(None, ge=0, le=240)
    infer_ms: float | None = Field(None, ge=0, le=10_000)
    app_version: str | None = Field(None, max_length=40)


class RepIn(Strict):
    id: uuid.UUID
    idx: int = Field(ge=0, le=999)
    outcome: Literal["rep", "partial", "aborted"]
    started_ms: int = Field(ge=0, le=86_400_000)
    ended_ms: int = Field(ge=0, le=86_400_000)
    peak: Metric | None = None
    features: MetricDict = {}
    quality_flags: list[QualityFlag] = Field([], max_length=16)
    personal_score: Unit | None = None
    abstained: bool = False

    @model_validator(mode="after")
    def _order(self) -> RepIn:
        if self.ended_ms < self.started_ms:
            raise ValueError("ended_ms before started_ms")
        return self


TRACE_POINTS = {"hand": 21, "arm": 9}  # arm: pose 0, 11–16, 23, 24 (nose, shoulders, elbows, wrists, hips)


class TraceIn(Strict):
    """Landmarks for replay: each frame is [t_ms, x0, y0, …] with coordinates × 1000 as integers, or [t_ms] when nothing
    was seen. layout "hand": the exercised hand's 21 points; "arm": 9 pose points (nose, shoulders, elbows, wrists,
    hips). At most 10 fps and 90 s (900 frames)."""

    fps: int = Field(ge=1, le=10)
    side: Side
    layout: Literal["hand", "arm"] = "hand"
    frames: list[list[int]] = Field(max_length=900)

    @model_validator(mode="after")
    def _shape(self) -> TraceIn:
        n = 1 + 2 * TRACE_POINTS[self.layout]
        for fr in self.frames:
            if len(fr) not in (1, n):
                raise ValueError(f"each frame is [t_ms] or [t_ms, {n - 1} coordinates]")
            if fr[0] < 0 or fr[0] > 86_400_000 or any(v < -1000 or v > 2000 for v in fr[1:]):
                raise ValueError("trace values out of range")
        return self


class AttemptIn(Strict):
    id: uuid.UUID
    exercise_slug: Slug
    exercise_version: int = Field(ge=1, le=10_000)
    side: Side
    framing: Literal["upper_body", "close_up", "face", "audio"] | None = None
    started_at: DeviceTime
    ended_at: DeviceTime | None = None
    calibration_id: uuid.UUID | None = None
    reps_completed: int = Field(0, ge=0, le=1000)
    reps_partial: int = Field(0, ge=0, le=1000)
    reps_aborted: int = Field(0, ge=0, le=1000)
    summary: SmallJSON = {}
    reps: list[RepIn] = Field([], max_length=500)
    trace: TraceIn | None = None

    @model_validator(mode="after")
    def _check(self) -> AttemptIn:
        if self.ended_at and self.ended_at < self.started_at:
            raise ValueError("ended_at before started_at")
        idx = [r.idx for r in self.reps]
        if len(idx) != len(set(idx)):
            raise ValueError("duplicate rep idx")
        if len({r.id for r in self.reps}) != len(self.reps):
            raise ValueError("duplicate rep id")
        return self


class SessionIn(Strict):
    id: uuid.UUID
    started_at: DeviceTime
    ended_at: DeviceTime | None = None
    client_updated_at: DeviceTime = Field(
        description="Device time of the last local change; newer wins (LWW)"
    )
    programme_version: int | None = Field(None, ge=1)
    device: DeviceInfo = DeviceInfo()
    model_versions: dict[str, ShortText] = Field({}, max_length=16)
    attempts: list[AttemptIn] = Field([], max_length=50)

    @model_validator(mode="after")
    def _check(self) -> SessionIn:
        if self.ended_at and self.ended_at < self.started_at:
            raise ValueError("ended_at before started_at")
        if len({a.id for a in self.attempts}) != len(self.attempts):
            raise ValueError("duplicate attempt id")
        rep_ids = [r.id for a in self.attempts for r in a.reps]
        if len(set(rep_ids)) != len(rep_ids):
            raise ValueError("duplicate rep id across attempts")
        return self


class CalibrationIn(Strict):
    id: uuid.UUID
    exercise_slug: Slug
    side: Side
    kind: CalibrationKind = CalibrationKind.range
    framing: Literal["upper_body", "close_up", "face", "audio"] | None = None
    values: MetricDict
    recorded_at: DeviceTime

    @model_validator(mode="after")
    def _range(self) -> CalibrationIn:
        lo, hi = self.values.get("lo"), self.values.get("hi")
        if self.kind == CalibrationKind.range and (lo is None or hi is None or hi <= lo):
            raise ValueError("range calibration needs values.lo < values.hi")
        return self


class AssessmentIn(Strict):
    id: uuid.UUID
    kind: AssessmentKind
    data: MediumJSON
    summary_score: Metric | None = None
    recorded_at: DeviceTime


class SymptomCheckIn(Strict):
    id: uuid.UUID
    context: SymptomContext
    pain: int | None = Field(None, ge=0, le=10)
    fatigue: int | None = Field(None, ge=0, le=10)
    mood: int | None = Field(None, ge=0, le=4, description="Journal mood: 0 very low … 4 very good")
    red_flags: list[RedFlag] = Field([], max_length=10)
    note: str | None = Field(None, max_length=500)
    session_id: uuid.UUID | None = None
    recorded_at: DeviceTime


class SyncIn(Strict):
    sessions: list[SessionIn] = Field([], max_length=50)
    calibrations: list[CalibrationIn] = Field([], max_length=100)
    assessments: list[AssessmentIn] = Field([], max_length=100)
    symptom_checks: list[SymptomCheckIn] = Field([], max_length=100)


class SyncItemResult(Strict):
    kind: Literal["session", "calibration", "assessment", "symptom_check"]
    id: uuid.UUID
    status: Literal["created", "updated", "unchanged", "rejected"]
    code: str | None = None


class SyncOut(Strict):
    results: list[SyncItemResult]
    server_time: datetime
    alerts_created: int = 0


# ---- read models -------------------------------------------------------------------------------------------------


class RepOut(Out):
    id: uuid.UUID
    idx: int
    outcome: str
    started_ms: int
    ended_ms: int
    peak: float | None
    features: dict[str, float | None]
    quality_flags: list[str]
    personal_score: float | None
    abstained: bool
    label: RepLabel | None
    labelled_by: uuid.UUID | None
    labelled_at: datetime | None


class AttemptOut(Out):
    id: uuid.UUID
    exercise_slug: str
    exercise_version: int
    side: Side
    framing: str | None
    started_at: datetime
    ended_at: datetime | None
    calibration_id: uuid.UUID | None
    reps_completed: int
    reps_partial: int
    reps_aborted: int
    summary: dict


class AttemptDetail(AttemptOut):
    reps: list[RepOut]
    has_trace: bool = False


class TraceOut(Strict):
    attempt_id: uuid.UUID
    exercise_slug: str
    fps: int
    side: Side
    layout: Literal["hand", "arm"] = "hand"
    frames: list[list[int]]


class RepRow(RepOut):
    """A repetition with its context, for the therapist's review queue and for training personal models."""

    attempt_id: uuid.UUID
    session_id: uuid.UUID
    exercise_slug: str
    side: Side
    session_started_at: datetime
    has_trace: bool


class SessionOut(Out):
    id: uuid.UUID
    patient_id: uuid.UUID
    recorded_by: uuid.UUID | None
    started_at: datetime
    ended_at: datetime | None
    programme_version: int | None
    device: dict
    model_versions: dict
    client_updated_at: datetime
    reps_completed: int = 0
    exercises: list[str] = []


class SessionDetail(SessionOut):
    attempts: list[AttemptDetail]


class SessionPage(Strict):
    items: list[SessionOut]
    next_cursor: str | None


class LabelIn(Strict):
    label: RepLabel | None


class CalibrationOut(Out):
    id: uuid.UUID
    exercise_slug: str
    side: Side
    kind: CalibrationKind
    framing: str | None
    values: dict[str, float | None]
    recorded_at: datetime


class AssessmentOut(Out):
    id: uuid.UUID
    kind: AssessmentKind
    data: dict
    summary_score: float | None
    recorded_at: datetime


class SymptomCheckOut(Out):
    id: uuid.UUID
    context: SymptomContext
    pain: int | None
    fatigue: int | None
    mood: int | None
    red_flags: list[str]
    note: str | None
    session_id: uuid.UUID | None
    recorded_at: datetime


class PersonalModelIn(Strict):
    exercise_slug: Slug
    side: Side
    model: LargeJSON = Field(
        description="PersonalModelJSON from packages/vision (features, median, mean, std, w, b, abstain, n; optional "
        "prior, alpha, oodZ and the standardised training reps)"
    )
    n_reps: int = Field(ge=2, le=10_000)
    metrics: SmallJSON = {}

    @model_validator(mode="after")
    def _shape(self) -> PersonalModelIn:
        m = self.model
        need = {"features", "w", "b", "mean", "std", "median"}
        missing = need - set(m)
        if missing:
            raise ValueError(f"model missing keys: {sorted(missing)}")
        n = len(m["features"]) if isinstance(m["features"], list) else -1
        for k in ("w", "mean", "std", "median"):
            if not isinstance(m[k], list) or len(m[k]) != n:
                raise ValueError(f"model.{k} must be a list with one value per feature")
        return self


class PersonalModelOut(Out):
    id: uuid.UUID
    exercise_slug: str
    side: Side
    version: int
    model: dict
    n_reps: int
    metrics: dict
    created_by: uuid.UUID | None
    created_at: datetime
