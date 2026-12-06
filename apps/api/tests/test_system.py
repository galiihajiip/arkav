async def test_health(client):
    r = await client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


async def test_ready_reports_dependencies(client):
    r = await client.get("/ready")
    assert r.status_code == 200, r.text
    assert r.json() == {"status": "ok", "database": "ok", "redis": "ok"}


async def test_hello_persists_and_counts(client):
    first = (await client.post("/api/v1/hello", json={"source": "pytest"})).json()
    second = (await client.post("/api/v1/hello", json={"source": "pytest"})).json()
    assert second["total_pings"] == first["total_pings"] + 1
    assert second["message_key"] == "hello.connected"


async def test_request_id_header_round_trips(client):
    r = await client.get("/health", headers={"x-request-id": "abc123"})
    assert r.headers["x-request-id"] == "abc123"


async def test_hello_rejects_bad_payload(client):
    r = await client.post("/api/v1/hello", json={"source": 123})
    assert r.status_code == 422


async def test_client_errors_are_logged_validated_and_limited(client, capsys):
    from app.config import get_settings

    body = {
        "kind": "boundary",
        "message": "TypeError: x is undefined",
        "stack": "at Progress (index.js:1:2)",
        "route": "/progres",
        "app_version": "0.15.0",
        "online": True,
    }
    r = await client.post("/api/v1/client-errors", json=body)
    assert r.status_code == 204
    assert "client.error" in capsys.readouterr().out
    assert (await client.post("/api/v1/client-errors", json={**body, "kind": "other"})).status_code == 422
    assert (
        await client.post("/api/v1/client-errors", json={**body, "message": "x" * 301})
    ).status_code == 422
    assert (await client.post("/api/v1/client-errors", json={**body, "email": "a@b.c"})).status_code == 422
    limit = get_settings().rl_client_errors_per_ip
    codes = [(await client.post("/api/v1/client-errors", json=body)).status_code for _ in range(limit)]
    assert codes[-1] == 429
