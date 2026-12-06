from typing import Annotated, Literal

import structlog
from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from redis.asyncio import Redis
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core import ratelimit
from app.db import get_session
from app.models import Ping

router = APIRouter()
log = structlog.get_logger()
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


# ---- Client error telemetry (Block 16) --------------------------------------------------------------------------


class ClientErrorIn(BaseModel):
    """A crash or unhandled error in the web app. Sanitised on the device (no query strings, ids replaced); no
    personal or health data. Logged as `client.error` so crashes show up next to the API's own logs."""

    model_config = {"extra": "forbid", "str_strip_whitespace": True}
    kind: Literal["error", "unhandledrejection", "boundary", "chunk"]
    message: str = Field(max_length=300)
    stack: str | None = Field(None, max_length=4000)
    route: str | None = Field(None, max_length=120)
    app_version: str | None = Field(None, max_length=40)
    user_agent: str | None = Field(None, max_length=300)
    online: bool | None = None


@router.post("/api/v1/client-errors", status_code=204, tags=["system"])
async def client_error(body: ClientErrorIn, request: Request) -> Response:
    """Report a client-side error (anonymous allowed; rate limited per IP)."""
    ip = request.client.host if request.client else "unknown"
    await ratelimit.hit(f"clienterr:ip:{ip}", get_settings().rl_client_errors_per_ip, 60)
    log.warning("client.error", **body.model_dump())
    return Response(status_code=204)
