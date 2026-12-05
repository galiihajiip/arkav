"""Recorded practice. IDs are generated on the device (UUIDv4/v7) so offline uploads are idempotent (ADR-0009)."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import CalibrationKind, RepLabel, Side, col_enum
from app.models.users import JSONType


class TrainingSession(Base):
    __tablename__ = "training_sessions"
    __table_args__ = (Index("ix_training_sessions_patient_started", "patient_id", "started_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    programme_version: Mapped[int | None] = mapped_column(Integer)
    device: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    model_versions: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    client_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ExerciseAttempt(Base):
    __tablename__ = "exercise_attempts"
    __table_args__ = (Index("ix_exercise_attempts_session", "session_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("training_sessions.id", ondelete="CASCADE"))
    exercise_slug: Mapped[str] = mapped_column(String(64))
    exercise_version: Mapped[int] = mapped_column(Integer)
    side: Mapped[Side] = mapped_column(col_enum(Side, "side"))
    framing: Mapped[str | None] = mapped_column(String(16))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    calibration_id: Mapped[uuid.UUID | None] = mapped_column()
    reps_completed: Mapped[int] = mapped_column(Integer, default=0)
    reps_partial: Mapped[int] = mapped_column(Integer, default=0)
    reps_aborted: Mapped[int] = mapped_column(Integer, default=0)
    summary: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    # Optional downsampled hand-landmark trace for therapist replay (derived data, never video; cloud_sync consent).
    # none_as_null: Python None must become SQL NULL (not JSON null) so COALESCE keeps an existing trace.
    trace: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True), deferred=True)


class Rep(Base):
    __tablename__ = "reps"
    __table_args__ = (UniqueConstraint("attempt_id", "idx", name="uq_reps_attempt_idx"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    attempt_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("exercise_attempts.id", ondelete="CASCADE"))
    idx: Mapped[int] = mapped_column(Integer)
    outcome: Mapped[str] = mapped_column(String(12))  # rep | partial | aborted (engine event)
    started_ms: Mapped[int] = mapped_column(Integer)
    ended_ms: Mapped[int] = mapped_column(Integer)
    peak: Mapped[float | None] = mapped_column(Float)
    features: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    quality_flags: Mapped[list[str]] = mapped_column(JSONType, default=list)
    personal_score: Mapped[float | None] = mapped_column(Float)
    abstained: Mapped[bool] = mapped_column(Boolean, default=False)
    # Therapist label (M11 training data). Server-owned: sync never overwrites it.
    label: Mapped[RepLabel | None] = mapped_column(col_enum(RepLabel, "rep_label"))
    labelled_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    labelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Calibration(Base):
    __tablename__ = "calibrations"
    __table_args__ = (
        Index("ix_calibrations_patient_ex", "patient_id", "exercise_slug", "side", "recorded_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    exercise_slug: Mapped[str] = mapped_column(String(64))
    side: Mapped[Side] = mapped_column(col_enum(Side, "side"))
    kind: Mapped[CalibrationKind] = mapped_column(col_enum(CalibrationKind, "calibration_kind"))
    framing: Mapped[str | None] = mapped_column(String(16))
    values: Mapped[dict[str, Any]] = mapped_column(JSONType)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PersonalModel(Base):
    """M11 per-patient classifier (PersonalModelJSON from packages/vision), trained on device from labelled reps."""

    __tablename__ = "personal_models"
    __table_args__ = (
        UniqueConstraint("patient_id", "exercise_slug", "side", "version", name="uq_personal_models_version"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    exercise_slug: Mapped[str] = mapped_column(String(64))
    side: Mapped[Side] = mapped_column(col_enum(Side, "side"))
    version: Mapped[int] = mapped_column(Integer)
    model: Mapped[dict[str, Any]] = mapped_column(JSONType)
    n_reps: Mapped[int] = mapped_column(Integer)
    metrics: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
