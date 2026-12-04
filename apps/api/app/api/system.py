from typing import Annotated

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel
from redis.asyncio import Redis
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_session
from app.models import Ping

router = APIRouter()
SessionDep = Annotated[AsyncSession, Depends(get_session)]


class Health(BaseModel):
    status: str
    version: str


class Ready(BaseModel):
    status: str
    database: str
    redis: str


class HelloIn(BaseModel):
    source: str = "web"


class HelloOut(BaseModel):
    message_key: str
    total_pings: int
    version: str


@router.get("/health", response_model=Health)
async def health() -> Health:
    """Liveness: the process is up (no dependency checks)."""
    return Health(status="ok", version=get_settings().version)


@router.get("/ready", response_model=Ready)
async def ready(response: Response, session: SessionDep) -> Ready:
    """Readiness: database and Redis reachable."""
    db_ok, redis_ok = "ok", "ok"
    try:
        await session.execute(text("SELECT 1"))
    except Exception:
        db_ok = "error"
    try:
        r = Redis.from_url(get_settings().redis_url)
        await r.ping()
        await r.aclose()
    except Exception:
        redis_ok = "error"
    ok = db_ok == "ok" and redis_ok == "ok"
    if not ok:
        response.status_code = 503
    return Ready(status="ok" if ok else "degraded", database=db_ok, redis=redis_ok)


@router.post("/api/v1/hello", response_model=HelloOut)
async def hello(body: HelloIn, session: SessionDep) -> HelloOut:
    """End-to-end check used by the PWA: writes a row and returns the running total."""
    session.add(Ping(source=body.source[:64]))
    await session.commit()
    total = (await session.execute(select(func.count()).select_from(Ping))).scalar_one()
    return HelloOut(message_key="hello.connected", total_pings=total, version=get_settings().version)
