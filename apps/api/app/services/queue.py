"""Enqueue background jobs on the arq worker."""

from __future__ import annotations

import structlog
from arq import create_pool
from arq.connections import ArqRedis, RedisSettings

from app.config import get_settings

log = structlog.get_logger()
_pool: ArqRedis | None = None


async def pool() -> ArqRedis:
    global _pool
    if _pool is None:
        _pool = await create_pool(RedisSettings.from_dsn(get_settings().redis_url), retry=0)
    return _pool


async def close() -> None:
    global _pool
    if _pool is not None:
        await _pool.aclose()
    _pool = None


async def enqueue(fn: str, *args, job_id: str | None = None, defer_s: float | None = None, at=None) -> bool:
    """Enqueue (optionally after `defer_s` seconds or at a time); returns False (and logs) if Redis is unreachable."""
    global _pool
    try:
        await (await pool()).enqueue_job(fn, *args, _job_id=job_id, _defer_by=defer_s, _defer_until=at)
        return True
    except Exception:
        log.warning("queue.enqueue_failed", fn=fn)
        _pool = None
        return False


async def enqueue_soft(fn: str, *args) -> None:
    """For best-effort follow-ups whose result is not awaited by the user."""
    await enqueue(fn, *args)
