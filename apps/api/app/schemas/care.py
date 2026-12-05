from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import model_validator

from app.models.enums import AlertKind, ReportStatus, Role, Severity
from app.schemas.common import Out, Strict


class AlertOut(Out):
    id: uuid.UUID
    patient_id: uuid.UUID
    kind: AlertKind
    severity: Severity
    message_key: str
    data: dict
    created_at: datetime
    acknowledged_by: uuid.UUID | None
    acknowledged_at: datetime | None


class ReportIn(Strict):
    period_start: date
    period_end: date

    @model_validator(mode="after")
    def _range(self) -> ReportIn:
        days = (self.period_end - self.period_start).days
        if days < 0 or days > 92:
            raise ValueError("period must be 1–93 days")
        return self


class ReportOut(Out):
    id: uuid.UUID
    patient_id: uuid.UUID
    period_start: date
    period_end: date
    status: ReportStatus
    data: dict | None
    error: str | None
    created_at: datetime
    completed_at: datetime | None


class AdminUserOut(Out):
    id: uuid.UUID
    role: Role
    display_name: str
    email: str | None
    phone: str | None
    verified: bool
    is_synthetic: bool
    created_at: datetime
    disabled_at: datetime | None


class AuditAdminOut(Out):
    id: int
    at: datetime
    actor_id: uuid.UUID | None
    actor_role: str | None
    action: str
    patient_id: uuid.UUID | None
    target_type: str | None
    target_id: str | None
    ip: str | None
