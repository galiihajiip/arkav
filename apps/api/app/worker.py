"""Background worker (arq). Jobs for reports, alerts and summaries are added in later blocks."""
from arq.connections import RedisSettings

from app.config import get_settings


async def heartbeat(ctx: dict) -> str:
    return "ok"


class WorkerSettings:
    functions = [heartbeat]
    redis_settings = RedisSettings.from_dsn(get_settings().redis_url)
    max_jobs = 10
