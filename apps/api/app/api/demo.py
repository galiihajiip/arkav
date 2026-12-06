"""Demo mode (Block 17): one-tap sign-in to the SYNTHETIC demo accounts for the pitch and the video.

Off unless REGAIN_DEMO_MODE=true (`make demo`). When off, every route here answers 404, as if it did not exist. Only
accounts with is_synthetic=true under demo.example.com can be reached, so real data is never exposed, and the demo
password never has to be typed on stage or shipped in the web app.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel
from sqlalchemy import select

from app.api.auth import _start_session
from app.config import get_settings
from app.core.deps import SessionDep
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import User
from app.schemas.auth import AuthOut
from app.schemas.common import Strict

router = APIRouter(prefix="/api/v1/demo", tags=["demo"], responses=ERROR_RESPONSES)

DemoAccount = Literal["patient", "patient2", "caregiver", "therapist"]
EMAILS: dict[str, str] = {
    "patient": "budi@demo.example.com",
    "patient2": "wati@demo.example.com",
    "caregiver": "keluarga@demo.example.com",
    "therapist": "terapis@demo.example.com",
}


class DemoInfo(BaseModel):
    enabled: bool
    accounts: list[str]


class DemoLoginIn(Strict):
    account: DemoAccount


@router.get("", response_model=DemoInfo)
async def demo_info() -> DemoInfo:
    """Whether demo mode is on (the web app shows the DEMO badge and the presenter page only then)."""
    on = get_settings().demo_mode
    return DemoInfo(enabled=on, accounts=list(EMAILS) if on else [])


@router.post("/login", response_model=AuthOut)
async def demo_login(body: DemoLoginIn, request: Request, response: Response, db: SessionDep) -> AuthOut:
    if not get_settings().demo_mode:
        raise AppError(404, ErrorCode.not_found)
    user = (
        await db.execute(select(User).where(User.email == EMAILS[body.account], User.is_synthetic.is_(True)))
    ).scalar_one_or_none()
    if user is None:
        raise AppError(404, ErrorCode.not_found)  # run `make demo` (or `make seed-demo`) first
    return await _start_session(db, user, request, response, "cookie")
