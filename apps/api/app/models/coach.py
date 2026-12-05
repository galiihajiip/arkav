"""M7 coach (Block 13, ADR-0017): adaptive-plan decisions and the LLM call log."""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import Date, DateTime, Float, ForeignKey, Index, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.users import JSONType


class PlanDecision(Base):
    """Today's dose for one prescribed exercise and why (one row per patient, exercise and WIB day)."""

    __tablename__ = "plan_decisions"
    __table_args__ = (
        UniqueConstraint("patient_id", "day", "exercise_slug", name="uq_plan_decisions_day"),
        Index("ix_plan_decisions_patient_day", "patient_id", "day"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    day: Mapped[date] = mapped_column(Date)
    exercise_slug: Mapped[str] = mapped_column(String(64))
    programme_version: Mapped[int | None] = mapped_column(Integer)
    action: Mapped[str] = mapped_column(String(16))
    rule: Mapped[str] = mapped_column(String(8))
    reason: Mapped[str] = mapped_column(String(40))
    params: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    dose: Mapped[dict[str, int]] = mapped_column(JSONType)
    prescribed: Mapped[dict[str, int]] = mapped_column(JSONType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LlmCall(Base):
    """One coach request: which route answered it, and what an LLM call cost (no prompt or answer text is stored)."""

    __tablename__ = "llm_calls"
    __table_args__ = (
        Index("ix_llm_calls_created", "created_at"),
        Index("ix_llm_calls_user", "user_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    patient_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    purpose: Mapped[str] = mapped_column(String(24))  # ask | weekly_summary | session_digest | motivation
    route: Mapped[str] = mapped_column(String(16))  # llm | template | emergency | clinician | blocked
    provider: Mapped[str | None] = mapped_column(String(24))
    model: Mapped[str | None] = mapped_column(String(64))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    outcome: Mapped[str] = mapped_column(String(32))  # ok | fallback:<why> | filtered:<why>
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
