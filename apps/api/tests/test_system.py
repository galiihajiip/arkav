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
