"""Platform administration. Admins manage accounts and the catalog; they cannot read patients' health data."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request
from sqlalchemy import select

from app.core.audit import record
from app.core.deps import AdminUser, SessionDep
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import AuditLog, User
from app.models.enums import Role
from app.schemas.care import AdminUserOut, AuditAdminOut

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], responses=ERROR_RESPONSES)


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(
    admin: AdminUser, db: SessionDep, role: Role | None = None, limit: int = Query(100, ge=1, le=500)
) -> list[AdminUserOut]:
    q = select(User).order_by(User.created_at.desc()).limit(limit)
    if role:
        q = q.where(User.role == role)
    return [AdminUserOut.model_validate(u) for u in (await db.execute(q)).scalars()]


@router.post("/users/{user_id}/verify", response_model=AdminUserOut)
async def verify_therapist(
    user_id: uuid.UUID, request: Request, admin: AdminUser, db: SessionDep
) -> AdminUserOut:
    u = await db.get(User, user_id)
    if u is None or u.role != Role.therapist:
        raise AppError(404, ErrorCode.not_found)
    u.verified = True
    record(db, "admin.verify_therapist", actor=admin, target_type="user", target_id=u.id, request=request)
    await db.commit()
    await db.refresh(u)
    return AdminUserOut.model_validate(u)


@router.get("/audit", response_model=list[AuditAdminOut])
async def audit(
    admin: AdminUser, db: SessionDep, limit: int = Query(200, ge=1, le=1000)
) -> list[AuditAdminOut]:
    rows = (await db.execute(select(AuditLog).order_by(AuditLog.id.desc()).limit(limit))).scalars()
    return [AuditAdminOut.model_validate(r) for r in rows]
