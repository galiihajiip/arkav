"""Integration tests run against a real PostgreSQL (the `regain_test` database created by the db init script).

REGAIN_DATABASE_URL must point at the test database; tests drop and recreate the schema via Alembic.
"""
import os

import pytest
from alembic import command
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import get_settings


@pytest.fixture(scope="session", autouse=True)
async def _schema():
    url = get_settings().database_url
    assert "test" in url, f"refusing to run tests against non-test database: {url}"
    eng = create_async_engine(url)
    async with eng.begin() as conn:
        await conn.execute(text("DROP SCHEMA public CASCADE"))
        await conn.execute(text("CREATE SCHEMA public"))
    await eng.dispose()
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "migrations"))
    cfg.attributes["database_url"] = url
    import asyncio

    await asyncio.to_thread(command.upgrade, cfg, "head")
    yield


@pytest.fixture
async def client():
    from app.main import create_app

    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
