from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import Field, field_validator

from app.models.enums import AffectedSide, ConsentKind, LinkRelation, LinkStatus
from app.schemas.common import Out, SmallJSON, Strict

Impairment = Literal["hand", "upper_limb", "face", "speech", "cognition", "balance", "vision", "swallowing"]


class EmergencyInfo(Strict):
    """Details for the Emergency page (Block 15): who to call and what to tell the 119 operator. All optional."""

    family_name: str | None = Field(None, max_length=80)
    family_phone: str | None = Field(None, max_length=24)
    address: str | None = Field(None, max_length=200)
    blood_thinner: Literal["yes", "no", "unknown"] | None = None
    notes: str | None = Field(None, max_length=300)

    @field_validator("family_phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        import re

        if not re.fullmatch(r"\+?[0-9 ()-]+", v) or not 6 <= sum(c.isdigit() for c in v) <= 20:
            raise ValueError("phone: 6-20 digits, optional leading +")
        return v


class ProfileOut(Out):
    affected_side: AffectedSide
    impairments: list[str]
    birth_year: int | None
    stroke_date: date | None
    seated_only: bool
    extra: dict
    emergency: EmergencyInfo | None = None


class ProfilePatch(Strict):
    affected_side: AffectedSide | None = None
    impairments: list[Impairment] | None = Field(None, max_length=8)
    birth_year: int | None = Field(None, ge=1900, le=2026)
    stroke_date: date | None = None
    seated_only: bool | None = None
    extra: SmallJSON | None = None
    emergency: EmergencyInfo | None = None


class PatientSummary(Strict):
    id: uuid.UUID
    display_name: str
    relation: str
    last_session_at: datetime | None
    open_alerts: int
    is_synthetic: bool
    # Therapist triage (Block 14): red / amber / green, with reason keys (triage.<reason>) and the numbers behind them.
    triage: str = "green"
    triage_reasons: list[str] = []
    practised_days_7: int = 0
    planned_days_7: int = 5
    reps_7: int = 0
    reps_prev_7: int = 0


class PatientOut(Strict):
    id: uuid.UUID
    display_name: str
    relation: str
    profile: ProfileOut
    is_synthetic: bool


class ConsentState(Strict):
    kind: ConsentKind
    granted: bool
    policy_version: str | None
    updated_at: datetime | None


class ConsentIn(Strict):
    kind: ConsentKind
    granted: bool
    policy_version: str = Field("2026-12", max_length=20)


class InviteIn(Strict):
    relation: LinkRelation


class InviteOut(Strict):
    link_id: uuid.UUID
    code: str = Field(description="Show to the caregiver/therapist once; valid 7 days, single use")
    expires_at: datetime


class AcceptIn(Strict):
    code: str = Field(min_length=8, max_length=12)


class LinkOut(Strict):
    id: uuid.UUID
    patient_id: uuid.UUID
    patient_name: str
    member_id: uuid.UUID | None
    member_name: str | None
    member_role: str | None
    member_verified: bool | None
    relation: LinkRelation
    status: LinkStatus
    created_at: datetime
    accepted_at: datetime | None
    code_expires_at: datetime | None


class AuditOut(Out):
    at: datetime
    actor_id: uuid.UUID | None
    actor_role: str | None
    actor_name: str | None = None
    action: str
    target_type: str | None
    target_id: str | None


class ConsentEvent(Strict):
    kind: ConsentKind
    granted: bool
    policy_version: str | None
    at: datetime
    by_patient: bool
