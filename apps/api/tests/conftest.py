"""Integration tests run against a real PostgreSQL (the `regain_test` database created by the db init script).

REGAIN_DATABASE_URL must point at the test database; tests drop and recreate the schema via Alembic.
Redis: tests use logical DB 1 so rate-limit counters never touch the dev stack's DB 0.
"""

import os

os.environ.setdefault("REGAIN_ARGON2_TIME_COST", "1")
os.environ.setdefault("REGAIN_ARGON2_MEMORY_KIB", "1024")
os.environ.setdefault("REGAIN_ARGON2_PARALLELISM", "1")
os.environ["REGAIN_COOKIE_SECURE"] = "false"
os.environ.setdefault("REGAIN_RL_LOGIN_PER_IP", "100000")
os.environ.setdefault("REGAIN_RL_REGISTER_PER_IP", "100000")
_redis = os.environ.get("REGAIN_REDIS_URL", "redis://redis:6379/0")
os.environ["REGAIN_REDIS_URL"] = _redis.rsplit("/", 1)[0] + "/1"

import asyncio  # noqa: E402
import uuid  # noqa: E402

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from redis.asyncio import Redis  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import create_async_engine  # noqa: E402

from app.config import get_settings  # noqa: E402

PASSWORD = "correct horse battery"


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
    await asyncio.to_thread(command.upgrade, cfg, "head")
    r = Redis.from_url(get_settings().redis_url)
    await r.flushdb()
    await r.aclose()
    from app import db
    from app.services.catalog import seed_catalog

    async for s in db.get_session():
        await seed_catalog(s)
    await db.dispose()
    yield


@pytest.fixture
async def client():
    from app.main import create_app

    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c


@pytest.fixture
async def dbs():
    from app import db

    async for s in db.get_session():
        yield s


class Actor:
    def __init__(self, user: dict, token: str):
        self.user, self.token = user, token
        self.id = user["id"]
        self.h = {"Authorization": f"Bearer {token}"}


async def make_actor(
    client: AsyncClient, role: str = "patient", *, name: str | None = None, verified: bool = False
) -> Actor:
    email = f"{role}-{uuid.uuid4().hex[:10]}@example.com"
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "role": role,
            "display_name": name or f"Test {role}",
            "email": email,
            "password": PASSWORD,
            "transport": "bearer",
        },
    )
    assert r.status_code == 201, r.text
    body = r.json()
    a = Actor(body["user"], body["token"])
    a.email = email
    if verified:
        await _verify(a.id)
        a.user["verified"] = True
    return a


async def _verify(user_id: str) -> None:
    from app import db
    from app.models import User

    async for s in db.get_session():
        u = await s.get(User, uuid.UUID(user_id))
        u.verified = True
        await s.commit()


async def make_admin(client: AsyncClient) -> Actor:
    from datetime import UTC, datetime, timedelta

    from app import db
    from app.core.security import hash_password, new_token, token_hash
    from app.models import AuthSession, User
    from app.models.enums import Role

    token = new_token()
    async for s in db.get_session():
        u = User(
            role=Role.admin,
            display_name="Test admin",
            email=f"admin-{uuid.uuid4().hex[:8]}@example.com",
            password_hash=await hash_password(PASSWORD),
            verified=True,
            preferences={},
        )
        s.add(u)
        await s.flush()
        s.add(
            AuthSession(
                user_id=u.id, token_hash=token_hash(token), expires_at=datetime.now(UTC) + timedelta(days=1)
            )
        )
        await s.commit()
        uid = str(u.id)
    r = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    assert r.json()["id"] == uid
    return Actor(r.json(), token)


async def consent(
    client: AsyncClient, patient: Actor, kind: str = "cloud_sync", granted: bool = True
) -> None:
    r = await client.post(
        f"/api/v1/patients/{patient.id}/consents", headers=patient.h, json={"kind": kind, "granted": granted}
    )
    assert r.status_code == 200, r.text


async def link(client: AsyncClient, patient: Actor, member: Actor, relation: str) -> str:
    r = await client.post(
        f"/api/v1/patients/{patient.id}/invites", headers=patient.h, json={"relation": relation}
    )
    assert r.status_code == 201, r.text
    r2 = await client.post("/api/v1/links/accept", headers=member.h, json={"code": r.json()["code"]})
    assert r2.status_code == 200, r2.text
    return r2.json()["id"]
