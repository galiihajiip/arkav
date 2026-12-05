"""API contract: the committed OpenAPI snapshot (source of the generated TS client) matches the app, every error code
is part of the schema, and the live catalog entries match packages/vision exercise definitions."""

import json
import re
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
    ts = (
        ROOT.parents[1] / "packages/vision/src/exercises.ts"
        if len(ROOT.parents) > 1
        else Path("/nonexistent")
    )
    if not ts.exists():
        pytest.skip("packages/ not mounted (container run); checked in CI")
    src = ts.read_text()
    for ex in (e for e in bundled() if e["status"] == "live" and e.get("kind") != "game"):
        block = src[src.index(f'id: "{ex["slug"]}"') :]
        block = block[: block.index("safety:")]
        rep = ex["rep"]
        assert re.search(
            rf"enter: {rep['enter']}, exit: {rep['exit']}, start: {rep['start']}, "
            rf"dwellMs: {rep['dwellMs']}, gapMs: {rep['gapMs']}",
            block,
        ), ex["slug"]
        for framing, signal in ex["signals"].items():
            assert f'{framing}: "{signal}"' in block, (ex["slug"], framing)
        assert ex["title"]["id"] in block and ex["instruction"]["en"] in block
