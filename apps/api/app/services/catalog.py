from __future__ import annotations

import json
from importlib import resources

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ExerciseDefinition


def bundled() -> list[dict]:
    return json.loads(resources.files("app.catalog").joinpath("exercises.json").read_text())


async def latest_versions(db: AsyncSession) -> dict[str, int]:
    rows = (
        await db.execute(
            select(ExerciseDefinition.slug, func.max(ExerciseDefinition.version)).group_by(
                ExerciseDefinition.slug
            )
        )
    ).all()
    return dict(rows)


async def seed_catalog(db: AsyncSession) -> int:
    """Insert bundled definitions that are not in the DB yet (idempotent; never rewrites an existing version)."""
    n = 0
    for ex in bundled():
        res = await db.execute(
            pg_insert(ExerciseDefinition)
            .values(slug=ex["slug"], version=ex["version"], module=ex["module"], status=ex["status"], data=ex)
            .on_conflict_do_nothing(index_elements=["slug", "version"])
        )
        n += res.rowcount or 0
    await db.commit()
    return n
