from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.core import ratelimit
from app.core.audit import record
from app.core.deps import CurrentUser, SessionDep, optional_user
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.core.security import (
    burn_time,
    hash_password,
    looks_like_email,
    new_token,
    normalise_phone,
    token_hash,
    verify_password,
)
from app.models import AuthSession, PatientProfile, User
from app.models.enums import Role
from app.schemas.auth import (
    AuthOut,
    DeleteAccountIn,
    LoginIn,
    MePatch,
    PasswordChangeIn,
    Preferences,
    RegisterIn,
    SessionOut,
    UserOut,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"], responses=ERROR_RESPONSES)


def _ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _bad_phone() -> AppError:
    return AppError(
        422,
        ErrorCode.validation_error,
        [{"loc": ["body", "phone"], "type": "phone", "msg": "invalid phone number"}],
    )


async def _start_session(
    db: SessionDep, user: User, request: Request, response: Response, transport: str
) -> AuthOut:
    s = get_settings()
    token = new_token()
    db.add(
        AuthSession(
            user_id=user.id,
            token_hash=token_hash(token),
            user_agent=(request.headers.get("user-agent") or "")[:300],
            expires_at=datetime.now(UTC) + timedelta(days=s.session_ttl_days),
        )
    )
    await db.commit()
    if transport == "cookie":
        response.set_cookie(
            s.session_cookie,
            token,
            max_age=s.session_ttl_days * 86400,
            httponly=True,
            secure=s.cookie_secure,
            samesite="lax",
            path="/",
        )
        return AuthOut(user=UserOut.model_validate(user))
    return AuthOut(user=UserOut.model_validate(user), token=token)


@router.post("/register", response_model=AuthOut, status_code=201)
async def register(body: RegisterIn, request: Request, response: Response, db: SessionDep) -> AuthOut:
    """Create a patient, caregiver or therapist account and sign in. Therapists start unverified (read-only)."""
    await ratelimit.hit(f"register:ip:{_ip(request)}", get_settings().rl_register_per_ip, 3600)
    phone = None
    if body.phone:
        phone = normalise_phone(body.phone)
        if phone is None:
            raise _bad_phone()
    email = body.email.lower() if body.email else None
    user = User(
        role=Role(body.role),
        display_name=body.display_name,
        email=email,
        phone=phone,
        password_hash=await hash_password(body.password),
        preferences=body.preferences.model_dump(),
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise AppError(409, ErrorCode.account_exists) from None
    if user.role == Role.patient:
        db.add(PatientProfile(user_id=user.id))
    record(
        db,
        "account.register",
        actor=user,
        patient_id=user.id if user.role == Role.patient else None,
        request=request,
    )
    return await _start_session(db, user, request, response, body.transport)


@router.post("/login", response_model=AuthOut)
async def login(body: LoginIn, request: Request, response: Response, db: SessionDep) -> AuthOut:
    s = get_settings()
    await ratelimit.hit(f"login:ip:{_ip(request)}", s.rl_login_per_ip, 60)
    ident = body.login.strip().lower() if looks_like_email(body.login) else normalise_phone(body.login)
    fail_key = f"login:fail:{ident}"
    await ratelimit.check(fail_key, s.rl_login_fail_per_account, 900)
    user = None
    if ident:
        user = (
            await db.execute(
                select(User).where(or_(User.email == ident, User.phone == ident), User.disabled_at.is_(None))
            )
        ).scalar_one_or_none()
    if user is None:
        await burn_time(body.password)
        ok = False
    else:
        ok = await verify_password(user.password_hash, body.password)
    if not ok:
        await ratelimit.hit(fail_key, s.rl_login_fail_per_account + 1, 900)
        raise AppError(401, ErrorCode.invalid_credentials)
    await ratelimit.reset(fail_key)
    return await _start_session(db, user, request, response, body.transport)


@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response, user: CurrentUser, db: SessionDep) -> Response:
    sid = getattr(request.state, "auth_session_id", None)
    if sid is not None:
        await db.execute(
            update(AuthSession).where(AuthSession.id == sid).values(revoked_at=datetime.now(UTC))
        )
        await db.commit()
    response = Response(status_code=204)
    response.delete_cookie(get_settings().session_cookie, path="/")
    return response


@router.get("/session", response_model=SessionOut)
async def session(user: Annotated[User | None, Depends(optional_user)]) -> SessionOut:
    """Who is signed in, if anyone. Always 200 (unlike /me), so the PWA can check without a console error."""
    return SessionOut(user=UserOut.model_validate(user) if user else None)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
async def patch_me(body: MePatch, user: CurrentUser, db: SessionDep) -> UserOut:
    if body.display_name is not None:
        user.display_name = body.display_name
    if body.preferences is not None:
        prefs = Preferences.model_validate(user.preferences or {}).model_dump()
        prefs.update(body.preferences.model_dump(exclude_none=True))
        user.preferences = prefs
    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/password", status_code=204)
async def change_password(
    body: PasswordChangeIn, request: Request, user: CurrentUser, db: SessionDep
) -> Response:
    """Change password; every other session of this account is signed out."""
    if not await verify_password(user.password_hash, body.current_password):
        raise AppError(401, ErrorCode.invalid_credentials)
    user.password_hash = await hash_password(body.new_password)
    sid = getattr(request.state, "auth_session_id", None)
    await db.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.id != sid, AuthSession.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    record(db, "account.password_change", actor=user, request=request)
    await db.commit()
    return Response(status_code=204)


@router.delete("/me", status_code=204)
async def delete_account(body: DeleteAccountIn, user: CurrentUser, db: SessionDep) -> Response:
    """Right to erasure (UU PDP): deletes the account and, for a patient, all their health data (cascade)."""
    if not await verify_password(user.password_hash, body.password):
        raise AppError(401, ErrorCode.invalid_credentials)
    await db.delete(user)
    await db.commit()
    response = Response(status_code=204)
    response.delete_cookie(get_settings().session_cookie, path="/")
    return response
