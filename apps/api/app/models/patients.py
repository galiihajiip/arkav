import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import AffectedSide, ConsentKind, LinkRelation, LinkStatus, col_enum
from app.models.users import JSONType


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    affected_side: Mapped[AffectedSide] = mapped_column(
        col_enum(AffectedSide, "affected_side"), default=AffectedSide.unknown
    )
    impairments: Mapped[list[str]] = mapped_column(JSONType, default=list)  # e.g. ["hand", "speech"]
    birth_year: Mapped[int | None] = mapped_column(Integer)
    stroke_date: Mapped[date | None] = mapped_column(Date)
    seated_only: Mapped[bool] = mapped_column(Boolean, default=True)  # fall-risk default (PRD M9)
    extra: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Consent(Base):
    """Append-only consent events; the latest event per kind is the current state (auditable history)."""

    __tablename__ = "consents"
    __table_args__ = (Index("ix_consents_patient_kind", "patient_id", "kind", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[ConsentKind] = mapped_column(col_enum(ConsentKind, "consent_kind"))
    granted: Mapped[bool] = mapped_column(Boolean)
    policy_version: Mapped[str] = mapped_column(String(20))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CareLink(Base):
    """Patient-granted, revocable access for a caregiver or therapist. Created as a pending invite with a one-time code."""

    __tablename__ = "care_links"
    __table_args__ = (
        Index("ix_care_links_patient", "patient_id"),
        Index("ix_care_links_member", "member_id"),
        Index(
            "uq_care_links_active_pair",
            "patient_id",
            "member_id",
            unique=True,
            postgresql_where="status = 'active'",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    member_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    relation: Mapped[LinkRelation] = mapped_column(col_enum(LinkRelation, "link_relation"))
    status: Mapped[LinkStatus] = mapped_column(
        col_enum(LinkStatus, "link_status"), default=LinkStatus.pending
    )
    code_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    code_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
