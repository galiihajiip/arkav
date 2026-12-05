"""Fixed-window rate limiting in Redis. Fails open (logged) if Redis is down: argon2 cost still bounds brute force,
and refusing every login when the cache restarts would lock elderly users out."""

from __future__ import annotations

import structlog
from redis.asyncio import Redis

from app.config import get_settings
from app.core.errors import AppError, ErrorCode

log = structlog.get_logger()
_redis: Redis | None = None


def redis() -> Redis:
    global _redis
    if _redis is None:
        _redis = Redis.from_url(get_settings().redis_url, socket_timeout=1.0, socket_connect_timeout=1.0)
    return _redis


async def close() -> None:
    global _redis
    if _redis is not None:
        await _redis.aclose()
    _redis = None


async def _count(key: str, window_s: int, incr: bool = True) -> tuple[int, int]:
    r = redis()
    if incr:
        async with r.pipeline(transaction=True) as p:
            p.incr(key)
            p.expire(key, window_s, nx=True)
            p.ttl(key)
            n, _, ttl = await p.execute()
    else:
        async with r.pipeline(transaction=True) as p:
            p.get(key)
            p.ttl(key)
            n, ttl = await p.execute()
            n = int(n or 0)
    return int(n), max(int(ttl), 1)


async def hit(key: str, limit: int, window_s: int) -> None:
    """Count one event; raise 429 when the window's limit is exceeded."""
    try:
        n, ttl = await _count(f"rl:{key}", window_s)
    except Exception:
        log.warning("ratelimit.unavailable", key=key)
        return
    if n > limit:
        raise AppError(429, ErrorCode.rate_limited, headers={"Retry-After": str(ttl)})


async def check(key: str, limit: int, window_s: int) -> None:
    """Raise 429 if the counter is already at the limit (does not count)."""
    try:
        n, ttl = await _count(f"rl:{key}", window_s, incr=False)
    except Exception:
        log.warning("ratelimit.unavailable", key=key)
        return
    if n >= limit:
        raise AppError(429, ErrorCode.rate_limited, headers={"Retry-After": str(ttl)})


async def reset(key: str) -> None:
    try:
        await redis().delete(f"rl:{key}")
    except Exception:
        log.warning("ratelimit.unavailable", key=key)
