import uuid

from app.config import get_settings
from tests.conftest import PASSWORD, make_actor


def email() -> str:
    return f"u-{uuid.uuid4().hex[:10]}@example.com"


async def test_register_login_with_email_and_phone(client):
    phone_local = f"0812{uuid.uuid4().int % 10**8:08d}"
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "role": "patient",
            "display_name": "Ibu Ani",
            "phone": phone_local,
            "password": PASSWORD,
            "transport": "bearer",
            "preferences": {"lang": "id", "text_scale": 1.4},
        },
    )
    assert r.status_code == 201, r.text
    u = r.json()["user"]
    assert u["phone"] == "+62" + phone_local[1:] and u["preferences"]["text_scale"] == 1.4
    for login in (phone_local, "+62 " + phone_local[1:], "62" + phone_local[1:]):
        r = await client.post(
            "/api/v1/auth/login", json={"login": login, "password": PASSWORD, "transport": "bearer"}
        )
        assert r.status_code == 200, (login, r.text)
    # A patient account gets a profile immediately.
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    p = (await client.get(f"/api/v1/patients/{u['id']}", headers=h)).json()
    assert p["profile"]["affected_side"] == "unknown" and p["profile"]["seated_only"] is True


async def test_wrong_password_and_unknown_user_look_the_same(client):
    a = await make_actor(client, "caregiver")
    r1 = await client.post("/api/v1/auth/login", json={"login": a.email, "password": "nope-nope"})
    r2 = await client.post("/api/v1/auth/login", json={"login": email(), "password": "nope-nope"})
    assert r1.status_code == r2.status_code == 401
    assert r1.json()["error"]["code"] == r2.json()["error"]["code"] == "invalid_credentials"


async def test_duplicate_account_conflict(client):
    a = await make_actor(client, "caregiver")
    r = await client.post(
        "/api/v1/auth/register",
        json={"role": "caregiver", "display_name": "x", "email": a.email.upper(), "password": PASSWORD},
    )
    assert r.status_code == 409 and r.json()["error"]["code"] == "account_exists"


async def test_cannot_self_register_as_admin_and_validation_never_echoes_password(client):
    r = await client.post(
        "/api/v1/auth/register",
        json={"role": "admin", "display_name": "x", "email": email(), "password": "secret-password-123"},
    )
    assert r.status_code == 422
    assert "secret-password-123" not in r.text
    r = await client.post(
        "/api/v1/auth/register", json={"role": "patient", "display_name": "x", "password": "short"}
    )
    assert r.status_code == 422 and "short" not in r.text.replace("string_too_short", "")
    r = await client.post(
        "/api/v1/auth/register",
        json={"role": "patient", "display_name": "x", "phone": "12", "password": PASSWORD},
    )
    assert r.status_code == 422


async def test_cookie_session_flow(client):
    em = email()
    r = await client.post(
        "/api/v1/auth/register",
        json={"role": "caregiver", "display_name": "Sari", "email": em, "password": PASSWORD},
    )
    assert r.status_code == 201 and r.json()["token"] is None
    set_cookie = r.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "samesite=lax" in set_cookie
    assert (await client.get("/api/v1/auth/me")).json()["email"] == em
    r = await client.patch("/api/v1/auth/me", json={"preferences": {"theme": "contrast"}})
    assert r.json()["preferences"] == {
        "lang": "auto",
        "text_scale": 1.0,
        "text_auto": True,
        "theme": "contrast",
        "voice": True,
        "voice_commands": False,
        "controls_side": "auto",
    }
    assert (await client.post("/api/v1/auth/logout")).status_code == 204
    client.cookies.clear()
    assert (await client.get("/api/v1/auth/me")).status_code == 401


async def test_logout_revokes_the_token(client):
    a = await make_actor(client, "patient")
    assert (await client.post("/api/v1/auth/logout", headers=a.h)).status_code == 204
    assert (await client.get("/api/v1/auth/me", headers=a.h)).status_code == 401


async def test_password_change_signs_out_other_sessions(client):
    a = await make_actor(client, "therapist")
    other = (
        await client.post(
            "/api/v1/auth/login", json={"login": a.email, "password": PASSWORD, "transport": "bearer"}
        )
    ).json()["token"]
    r = await client.post(
        "/api/v1/auth/password",
        headers=a.h,
        json={"current_password": PASSWORD, "new_password": "a new long passphrase"},
    )
    assert r.status_code == 204
    assert (await client.get("/api/v1/auth/me", headers=a.h)).status_code == 200
    assert (
        await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {other}"})
    ).status_code == 401
    bad = await client.post(
        "/api/v1/auth/password",
        headers=a.h,
        json={"current_password": "wrong-wrong", "new_password": "another passphrase"},
    )
    assert bad.status_code == 401


async def test_failed_logins_are_rate_limited_per_account(client):
    a = await make_actor(client, "caregiver")
    limit = get_settings().rl_login_fail_per_account
    codes = [
        (
            await client.post("/api/v1/auth/login", json={"login": a.email, "password": "wrong-pass"})
        ).status_code
        for _ in range(limit + 2)
    ]
    assert codes[:limit] == [401] * limit and codes[-1] == 429
    r = await client.post("/api/v1/auth/login", json={"login": a.email, "password": PASSWORD})
    assert r.status_code == 429 and int(r.headers["retry-after"]) > 0
    assert r.json()["error"]["message_key"] == "errors.rate_limited"


async def test_cross_site_unsafe_requests_are_refused(client):
    a = await make_actor(client, "patient")
    r = await client.patch(
        "/api/v1/auth/me", headers={**a.h, "Origin": "https://evil.example"}, json={"display_name": "pwned"}
    )
    assert r.status_code == 403 and r.json()["error"]["code"] == "csrf_origin"
    ok = await client.patch(
        "/api/v1/auth/me", headers={**a.h, "Origin": "http://test"}, json={"display_name": "ok"}
    )
    assert ok.status_code == 200
    ok = await client.patch(
        "/api/v1/auth/me", headers={**a.h, "Origin": "https://localhost"}, json={"display_name": "ok"}
    )
    assert ok.status_code == 200


async def test_oversized_body_is_refused(client):
    r = await client.post(
        "/api/v1/auth/login",
        content=b"x" * (get_settings().max_body_bytes + 1),
        headers={"content-type": "application/json"},
    )
    assert r.status_code == 413 and r.json()["error"]["code"] == "payload_too_large"


async def test_delete_account_erases_patient_data(client, dbs):
    from sqlalchemy import func, select

    from app.models import Consent, User
    from tests import factories as f
    from tests.conftest import consent

    p = await make_actor(client, "patient")
    await consent(client, p)
    await client.post(f"/api/v1/patients/{p.id}/sync", headers=p.h, json={"sessions": [f.session()]})
    bad = await client.request(
        "DELETE", "/api/v1/auth/me", headers=p.h, json={"password": "x", "confirm": "DELETE"}
    )
    assert bad.status_code == 401
    r = await client.request(
        "DELETE", "/api/v1/auth/me", headers=p.h, json={"password": PASSWORD, "confirm": "DELETE"}
    )
    assert r.status_code == 204
    pid = uuid.UUID(p.id)
    assert await dbs.get(User, pid) is None
    assert (
        await dbs.execute(select(func.count()).select_from(Consent).where(Consent.patient_id == pid))
    ).scalar() == 0
    assert (await client.get("/api/v1/auth/me", headers=p.h)).status_code == 401


async def test_error_body_shape_and_request_id(client):
    r = await client.get("/api/v1/nope", headers={"x-request-id": "rid-1"})
    assert r.status_code == 404
    assert r.json() == {
        "error": {
            "code": "not_found",
            "message_key": "errors.not_found",
            "details": [],
            "request_id": "rid-1",
        }
    }


async def test_session_endpoint_is_200_for_anonymous_and_signed_in(client):
    r = await client.get("/api/v1/auth/session")
    assert r.status_code == 200 and r.json() == {"user": None}
    a = await make_actor(client, "patient")
    r = await client.get("/api/v1/auth/session", headers=a.h)
    assert r.json()["user"]["id"] == a.id
    r = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer nonsense"})
    assert r.json() == {"user": None}
