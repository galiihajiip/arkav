"""API contract: the committed OpenAPI snapshot (source of the generated TS client) matches the app, every error code
is part of the schema, and the live catalog entries match packages/vision exercise definitions."""

import json
from pathlib import Path

import pytest

from app.core.errors import ErrorCode
from app.main import create_app
from app.services.catalog import bundled

ROOT = Path(__file__).resolve().parents[1]


def test_openapi_snapshot_is_current():
    current = create_app().openapi()
    snap = json.loads((ROOT / "openapi.json").read_text())
    assert snap == json.loads(json.dumps(current)), (
        "run `make api-client` to refresh openapi.json + the TS client"
    )


def test_error_codes_are_enumerated_in_schema():
    schema = create_app().openapi()["components"]["schemas"]["ErrorCode"]
    assert set(schema["enum"]) == {c.value for c in ErrorCode}


def test_live_catalog_matches_vision_package():
    """Latest version of every live exercise = the engine definition (signals, repetition rule, direction, version)."""
    snap = (
        ROOT.parents[1] / "packages/vision/test/fixtures/exercises.snapshot.json"
        if len(ROOT.parents) > 1
        else Path("/nonexistent")
    )
    if not snap.exists():
        pytest.skip("packages/ not mounted (container run); checked in CI")
    engine = {e["id"]: e for e in json.loads(snap.read_text())}
    latest: dict[str, dict] = {}
    for ex in bundled():
        if (
            ex["status"] == "live"
            and ex.get("kind")
            not in ("game", "face", "speech", "cognition", "mirror", "aot", "adl", "function_test", "sensor")
            and ex["version"] >= latest.get(ex["slug"], {}).get("version", 0)
        ):
            latest[ex["slug"]] = ex
    assert set(latest) == set(engine), "catalog live exercises and engine exercises differ"
    for slug, ex in latest.items():
        e = engine[slug]
        assert ex["version"] == e["version"], slug
        assert ex["signals"] == e["signals"], slug
        assert ex["rep"] == e["rep"], slug
        assert ex["title"] == e["title"] and ex["instruction"] == e["instruction"], slug


def test_live_face_catalog_matches_vision_package():
    """Block 10: live face exercises = packages/vision FACE_MOVES (blendshapes, repetition rule, version)."""
    snap = (
        ROOT.parents[1] / "packages/vision/test/fixtures/face_moves.snapshot.json"
        if len(ROOT.parents) > 1
        else Path("/nonexistent")
    )
    if not snap.exists():
        pytest.skip("packages/ not mounted (container run); checked in CI")
    engine = {m["id"]: m for m in json.loads(snap.read_text())}
    live = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "face"}
    assert set(live) == set(engine)
    for slug, ex in live.items():
        m = engine[slug]
        assert (ex["version"], ex["rep"]) == (m["version"], m["rep"]), slug
        assert ex["blendshapes"] == {"left": m["left"], "right": m["right"]}, slug


def test_live_speech_catalog_matches_speech_package():
    """Block 11: live speech tasks = packages/speech SPEECH_TASKS (version, metrics, limits)."""
    snap = (
        ROOT.parents[1] / "packages/speech/test/fixtures/speech_tasks.snapshot.json"
        if len(ROOT.parents) > 1
        else Path("/nonexistent")
    )
    if not snap.exists():
        pytest.skip("packages/ not mounted (container run); checked in CI")
    engine = {t["id"]: t for t in json.loads(snap.read_text())}
    live = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "speech"}
    assert set(live) == set(engine)
    for slug, ex in live.items():
        t = engine[slug]
        assert (ex["version"], ex["metrics"]) == (t["version"], t["metrics"]), slug
        assert ex["speech"] == {k: t[k] for k in ("maxSec", "stopSilenceSec", "items", "asr")}, slug


def _snapshot(rel: str):
    snap = ROOT.parents[1] / rel if len(ROOT.parents) > 1 else Path("/nonexistent")
    if not snap.exists():
        pytest.skip("packages/ not mounted (container run); checked in CI")
    return json.loads(snap.read_text())


def test_live_cognition_catalog_matches_cognition_package():
    """Block 12: live cognition games = packages/cognition GAMES (version, rounds, levels, metrics)."""
    engine = {g["id"]: g for g in _snapshot("packages/cognition/test/fixtures/cognition_games.snapshot.json")}
    live = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "cognition"}
    assert set(live) == set(engine)
    for slug, ex in live.items():
        g = engine[slug]
        assert (ex["version"], ex["metrics"]) == (g["version"], g["metrics"]), slug
        assert ex["cognition"] == {"rounds": g["rounds"], "optional": g["optional"], "levels": g["levels"]}, (
            slug
        )


def test_live_mirror_and_aot_catalog_match_vision_package():
    """Block 12: mirror moves = packages/vision MIRROR_MOVES; action-observation exemplars = aotLibrary.ts."""
    moves = {m["id"]: m for m in _snapshot("packages/vision/test/fixtures/mirror_moves.snapshot.json")}
    live = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "mirror"}
    assert set(live) == set(moves)
    for slug, ex in live.items():
        m = moves[slug]
        assert ex["version"] == m["version"] and ex["framing"] == [m["framing"]], slug
        assert ex["mirror"] == {
            k: m[k] for k in ("signal", "paceSec", "reps", "sets", "restSec", "ownReps")
        }, slug
    lib = {a["id"]: a for a in _snapshot("packages/vision/test/fixtures/aot_library.snapshot.json")}
    aot = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "aot"}
    assert set(aot) == set(lib)
    for slug, ex in aot.items():
        assert ex["aot"] == {k: lib[slug][k] for k in ("kind", "sides", "video", "source", "licence")}, slug


def test_live_adl_function_test_and_sensor_catalog_match_vision_package():
    """Block 12B: ADL tasks = adl.ts, function tests = ftest.ts, phone moves = motion.ts (versions and parameters)."""
    tasks = {t["id"]: t for t in _snapshot("packages/vision/test/fixtures/adl_tasks.snapshot.json")}
    adl = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "adl"}
    assert set(adl) == set(tasks)
    for slug, ex in adl.items():
        t = tasks[slug]
        assert ex["version"] == t["version"] and ex["adl"] == {
            k: t[k] for k in ("objects", "goal", "objectMoves")
        }, slug
    tools = _snapshot("packages/vision/test/fixtures/tools.snapshot.json")
    ft = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "function_test"}
    assert {f["id"]: f["version"] for f in tools["functionTests"]} == {
        s: ex["version"] for s, ex in ft.items()
    }
    sensor = {ex["slug"]: ex for ex in bundled() if ex["status"] == "live" and ex.get("kind") == "sensor"}
    assert {f"phone_{m['id']}": m["version"] for m in tools["motion"]} == {
        s: ex["version"] for s, ex in sensor.items()
    }
