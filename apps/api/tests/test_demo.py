"""Demo mode: off by default (404), on → one-tap sign-in to synthetic accounts only."""

from app.config import get_settings


async def test_demo_is_off_by_default(client):
    assert (await client.get("/api/v1/demo")).json() == {"enabled": False, "accounts": []}
    r = await client.post("/api/v1/demo/login", json={"account": "patient"})
    assert r.status_code == 404


async def test_demo_login_reaches_only_synthetic_accounts(client, dbs, monkeypatch):
    from sqlalchemy import delete

    from app.core.security import hash_password
    from app.models import User
    from app.models.enums import Role

    monkeypatch.setattr(get_settings(), "demo_mode", True)
    try:
        await _check_demo_login(client, dbs, hash_password, User, Role)
    finally:  # the demo addresses are unique: leave none behind for the seed tests
        await dbs.execute(
            delete(User).where(User.email.in_(["keluarga@demo.example.com", "terapis@demo.example.com"]))
        )
        await dbs.commit()


async def _check_demo_login(client, dbs, hash_password, User, Role):
    assert (await client.get("/api/v1/demo")).json()["enabled"] is True
    # Not seeded yet → 404 (no account to sign in to).
    assert (await client.post("/api/v1/demo/login", json={"account": "caregiver"})).status_code == 404
    # A real (non-synthetic) account at the demo address is never reachable.
    dbs.add(
        User(
            email="keluarga@demo.example.com",
            display_name="Bukan demo",
            role=Role.caregiver,
            password_hash=await hash_password("x" * 12),
            is_synthetic=False,
        )
    )
    await dbs.commit()
    assert (await client.post("/api/v1/demo/login", json={"account": "caregiver"})).status_code == 404
    dbs.add(
        User(
            email="terapis@demo.example.com",
            display_name="Demo Terapis",
            role=Role.therapist,
            password_hash=await hash_password("x" * 12),
            is_synthetic=True,
            verified=True,
        )
    )
    await dbs.commit()
    r = await client.post("/api/v1/demo/login", json={"account": "therapist"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "therapist"
    assert (await client.get("/api/v1/auth/session")).json()["user"]["email"] == "terapis@demo.example.com"
    assert (await client.post("/api/v1/demo/login", json={"account": "admin"})).status_code == 422
