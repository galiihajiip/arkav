"""Every cell of app.core.authz.MATRIX, exercised against the real endpoints with real accounts and links."""

import uuid
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core.authz import MATRIX, Perm, Rel, render_markdown
from tests import factories as f
from tests.conftest import consent, link, make_actor, make_admin

ACTORS = [
    "self",
    "caregiver",
    "therapist",
    "therapist_unverified",
    "admin",
    "stranger",
    "revoked",
    "other_patient",
]
REL_OF = {
    "self": Rel.self_,
    "caregiver": Rel.caregiver,
    "therapist": Rel.therapist,
    "therapist_unverified": Rel.therapist_unverified,
    "admin": Rel.admin,
    "stranger": Rel.none,
    "revoked": Rel.none,
    "other_patient": Rel.none,
}


@pytest_asyncio.fixture(scope="module")
async def world():
    from app.main import create_app

    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            p = await make_actor(c, "patient")
            await consent(c, p)
            cg = await make_actor(c, "caregiver")
            th = await make_actor(c, "therapist", verified=True)
            tu = await make_actor(c, "therapist")
            rv = await make_actor(c, "therapist", verified=True)
            await link(c, p, cg, "caregiver")
            await link(c, p, th, "therapist")
            await link(c, p, tu, "therapist")
            rv_link = await link(c, p, rv, "therapist")
            assert (await c.delete(f"/api/v1/links/{rv_link}", headers=p.h)).status_code == 204
            actors = {
                "self": p,
                "caregiver": cg,
                "therapist": th,
                "therapist_unverified": tu,
                "admin": await make_admin(c),
                "stranger": await make_actor(c, "caregiver"),
                "revoked": rv,
                "other_patient": await make_actor(c, "patient"),
            }
            s = f.session(n_reps=2, attempts=[f.attempt(2)])
            r = await c.post(
                f"/api/v1/patients/{p.id}/sync",
                headers=p.h,
                json={"sessions": [s], "symptom_checks": [f.symptom(red_flags=["dizziness"])]},
            )
            assert r.status_code == 200 and r.json()["alerts_created"] == 1, r.text
            alert = (await c.get(f"/api/v1/patients/{p.id}/alerts", headers=p.h)).json()[0]
            yield {
                "c": c,
                "p": p,
                "a": actors,
                "session": s,
                "rep": s["attempts"][0]["reps"][0]["id"],
                "alert": alert["id"],
            }


def request_for(perm: Perm, w) -> tuple[str, str, dict | None]:
    pid = w["p"].id
    base = f"/api/v1/patients/{pid}"
    return {
        Perm.profile_read: ("GET", base, None),
        Perm.profile_write: ("PATCH", f"{base}/profile", {"seated_only": True}),
        Perm.consent_read: ("GET", f"{base}/consents", None),
        Perm.consent_write: ("POST", f"{base}/consents", {"kind": "research", "granted": False}),
        Perm.links_read: ("GET", f"{base}/links", None),
        Perm.links_manage: ("POST", f"{base}/invites", {"relation": "caregiver"}),
        Perm.programme_read: ("GET", f"{base}/programme", None),
        Perm.programme_write: ("POST", f"{base}/programmes", {"items": [{"exercise_slug": "open_hand"}]}),
        Perm.recordings_read: ("GET", f"{base}/sessions", None),
        Perm.recordings_write: ("POST", f"{base}/sync", {"sessions": [f.session()]}),
        Perm.reps_label: ("PUT", f"/api/v1/reps/{w['rep']}/label", {"label": "complete"}),
        Perm.models_read: ("GET", f"{base}/personal-models", None),
        Perm.models_write: ("POST", f"{base}/personal-models", f.personal_model()),
        Perm.symptoms_read: ("GET", f"{base}/symptoms", None),
        Perm.symptoms_write: ("POST", f"{base}/symptoms", f.symptom()),
        Perm.alerts_read: ("GET", f"{base}/alerts", None),
        Perm.alerts_ack: ("POST", f"/api/v1/alerts/{w['alert']}/ack", None),
        Perm.reports_read: ("GET", f"{base}/reports", None),
        Perm.reports_create: (
            "POST",
            f"{base}/reports",
            {"period_start": "2026-11-01", "period_end": "2026-11-30"},
        ),
        Perm.access_log_read: ("GET", f"{base}/access-log", None),
        Perm.export: ("GET", f"{base}/export", None),
        Perm.notes_read: ("GET", f"{base}/notes", None),
        Perm.notes_write: ("POST", f"{base}/notes", {"body": "Latihan baik, lanjutkan."}),
    }[perm]


def test_every_permission_has_a_request():
    class W(dict):
        def __getitem__(self, k):
            return {"p": type("P", (), {"id": "x"})(), "rep": "r", "alert": "a"}[k]

    for perm in Perm:
        assert request_for(perm, W())


@pytest.mark.parametrize("actor", ACTORS)
@pytest.mark.parametrize("perm", list(Perm), ids=lambda p: p.value)
async def test_matrix_cell(world, perm: Perm, actor: str):
    c, who = world["c"], world["a"][actor]
    method, url, body = request_for(perm, world)
    r = await c.request(method, url, headers=who.h, json=body)
    rel = REL_OF[actor]
    if rel in (Rel.none, Rel.admin):
        assert r.status_code == 404, (perm, actor, r.status_code, r.text)
        assert r.json()["error"]["code"] in ("patient_not_found", "not_found")
    elif rel in MATRIX[perm]:
        assert 200 <= r.status_code < 300, (perm, actor, r.status_code, r.text)
    else:
        assert r.status_code == 403, (perm, actor, r.status_code, r.text)
        assert r.json()["error"]["code"] == "forbidden"


@pytest.mark.parametrize("actor", ["stranger", "revoked", "admin", "other_patient"])
async def test_objects_by_id_are_invisible_to_outsiders(world, actor):
    c, who = world["c"], world["a"][actor]
    assert (await c.get(f"/api/v1/sessions/{world['session']['id']}", headers=who.h)).status_code == 404
    rid = (
        await c.post(
            f"/api/v1/patients/{world['p'].id}/reports",
            headers=world["p"].h,
            json={"period_start": "2026-11-01", "period_end": "2026-11-02"},
        )
    ).json()["id"]
    assert (await c.get(f"/api/v1/reports/{rid}", headers=who.h)).status_code == 404


async def test_unauthenticated_is_401(world):
    r = await world["c"].get(f"/api/v1/patients/{world['p'].id}")
    assert r.status_code == 401 and r.json()["error"]["code"] == "not_authenticated"


async def test_unknown_patient_is_404_even_for_admin(world):
    r = await world["c"].get(f"/api/v1/patients/{uuid.uuid4()}", headers=world["a"]["admin"].h)
    assert r.status_code == 404


async def test_member_reads_are_in_the_patients_access_log(world):
    c, p = world["c"], world["p"]
    await c.get(f"/api/v1/patients/{p.id}/sessions", headers=world["a"]["caregiver"].h)
    log = (await c.get(f"/api/v1/patients/{p.id}/access-log", headers=p.h)).json()
    assert any(e["action"] == "sessions.list" and e["actor_id"] == world["a"]["caregiver"].id for e in log)


async def test_patient_list_shows_only_linked(world):
    c = world["c"]
    ids = [x["id"] for x in (await c.get("/api/v1/patients", headers=world["a"]["caregiver"].h)).json()]
    assert ids == [world["p"].id]
    assert (await c.get("/api/v1/patients", headers=world["a"]["stranger"].h)).json() == []
    assert (await c.get("/api/v1/patients", headers=world["a"]["revoked"].h)).json() == []
    assert (await c.get("/api/v1/patients", headers=world["a"]["admin"].h)).json() == []
    mine = (await c.get("/api/v1/patients", headers=world["p"].h)).json()
    assert [m["relation"] for m in mine] == ["self"]


def test_authz_doc_is_current():
    parents = Path(__file__).resolve().parents
    doc = parents[3] / "docs/api/AUTHZ.md" if len(parents) > 3 else Path("/nonexistent")
    if not doc.exists():
        pytest.skip("docs/ not mounted (container run); checked in CI")
    assert doc.read_text() == render_markdown(), "run `make authz-doc`"
