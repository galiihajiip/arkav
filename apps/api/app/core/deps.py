"""Request dependencies: DB session, current user (cookie or bearer), patient access checks."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.authz import CONSENT_REQUIRED, Perm, Rel, allowed
from app.core.errors import AppError, ErrorCode
from app.core.security import token_hash
from app.db import get_session
from app.models import AuthSession, CareLink, Consent, User
from app.models.enums import LinkRelation, LinkStatus, Role

SessionDep = Annotated[AsyncSession, Depends(get_session)]
TOUCH_EVERY = timedelta(minutes=5)


def _token_from(request: Request) -> str | None:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip() or None
    return request.cookies.get(get_settings().session_cookie)


async def optional_user(request: Request, db: SessionDep) -> User | None:
    token = _token_from(request)
    if not token:
        return None
    now = datetime.now(UTC)
    row = (
        await db.execute(
            select(AuthSession, User)
            .join(User, User.id == AuthSession.user_id)
            .where(
                AuthSession.token_hash == token_hash(token),
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > now,
                User.disabled_at.is_(None),
            )
        )
    ).first()
    if row is None:
        return None
    sess, user = row
    if now - sess.last_seen_at > TOUCH_EVERY:  # sliding expiry, written at most every 5 minutes
        sess.last_seen_at = now
        sess.expires_at = now + timedelta(days=get_settings().session_ttl_days)
        await db.commit()
    request.state.auth_session_id = sess.id
    return user


async def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise AppError(401, ErrorCode.not_authenticated)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


async def require_admin(user: CurrentUser) -> User:
    if user.role != Role.admin:
        raise AppError(403, ErrorCode.forbidden)
    return user


AdminUser = Annotated[User, Depends(require_admin)]


async def relation(db: AsyncSession, user: User, patient_id: uuid.UUID) -> Rel:
    if user.role == Role.admin:
        return Rel.admin
    if user.id == patient_id:
        return Rel.self_ if user.role == Role.patient else Rel.none
    link = (
        await db.execute(
            select(CareLink.relation)
            .where(
                CareLink.patient_id == patient_id,
                CareLink.member_id == user.id,
                CareLink.status == LinkStatus.active,
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    if link == LinkRelation.caregiver and user.role == Role.caregiver:
        return Rel.caregiver
    if link == LinkRelation.therapist and user.role == Role.therapist:
        return Rel.therapist if user.verified else Rel.therapist_unverified
    return Rel.none


async def consent_granted(db: AsyncSession, patient_id: uuid.UUID, kind: str) -> bool:
    latest = (
        await db.execute(
            select(Consent.granted)
            .where(Consent.patient_id == patient_id, Consent.kind == kind)
            .order_by(Consent.created_at.desc(), Consent.id.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    return bool(latest)


@dataclass
class Access:
    user: User
    patient_id: uuid.UUID
    rel: Rel

    @property
    def is_member(self) -> bool:
        return self.rel not in (Rel.self_,)


async def check_access(db: AsyncSession, user: User, patient_id: uuid.UUID, perm: Perm) -> Access:
    rel = await relation(db, user, patient_id)
    if rel in (Rel.none, Rel.admin):
        raise AppError(404, ErrorCode.patient_not_found)
    if not allowed(perm, rel):
        raise AppError(403, ErrorCode.forbidden)
    if perm in CONSENT_REQUIRED and not await consent_granted(db, patient_id, CONSENT_REQUIRED[perm]):
        raise AppError(
            403,
            ErrorCode.consent_required,
            details=[{"loc": ["consent"], "type": "consent_required", "msg": CONSENT_REQUIRED[perm]}],
        )
    return Access(user=user, patient_id=patient_id, rel=rel)


def require(perm: Perm):
    """Dependency for routes with a `{patient_id}` path parameter."""

    async def dep(patient_id: uuid.UUID, user: CurrentUser, db: SessionDep) -> Access:
        return await check_access(db, user, patient_id, perm)

    return Depends(dep)
