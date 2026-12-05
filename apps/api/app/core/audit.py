from __future__ import annotations

import uuid
from typing import Any

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog, User


def record(
    db: AsyncSession,
    action: str,
    *,
    actor: User | None,
    patient_id: uuid.UUID | None = None,
    target_type: str | None = None,
    target_id: Any = None,
    request: Request | None = None,
    data: dict[str, Any] | None = None,
) -> None:
    """Add an audit entry to the current transaction (committed together with the change it describes)."""
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            actor_role=actor.role.value if actor else None,
            action=action,
            patient_id=patient_id,
            target_type=target_type,
            target_id=str(target_id) if target_id is not None else None,
            ip=(request.client.host if request and request.client else None),
            data=data or {},
        )
    )
