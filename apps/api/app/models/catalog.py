import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import ExerciseStatus, Module, col_enum
from app.models.users import JSONType


class ExerciseDefinition(Base):
    """Versioned, data-driven exercise definition. A change creates a new version; sessions reference (slug, version)."""

    __tablename__ = "exercise_definitions"

    slug: Mapped[str] = mapped_column(String(64), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[Module] = mapped_column(col_enum(Module, "module"))
    status: Mapped[ExerciseStatus] = mapped_column(col_enum(ExerciseStatus, "exercise_status"))
    data: Mapped[dict[str, Any]] = mapped_column(JSONType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Programme(Base):
    """A patient's prescription. Versioned: every change is a new row; the highest version is active."""

    __tablename__ = "programmes"
    __table_args__ = (
        UniqueConstraint("patient_id", "version", name="uq_programmes_patient_version"),
        Index("ix_programmes_patient", "patient_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    version: Mapped[int] = mapped_column(Integer)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSONType)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
