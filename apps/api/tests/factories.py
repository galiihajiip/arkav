import uuid
from datetime import UTC, datetime, timedelta


def iso(dt: datetime) -> str:
    return dt.isoformat()


def rep(idx: int, **kw) -> dict:
    d = {
        "id": str(uuid.uuid4()),
        "idx": idx,
        "outcome": "rep",
        "started_ms": idx * 2000,
        "ended_ms": idx * 2000 + 1500,
        "peak": 0.9,
        "features": {"range": 0.8, "duration_s": 1.5},
        "quality_flags": [],
        "personal_score": 0.8,
        "abstained": False,
    }
    d.update(kw)
    return d


def attempt(n_reps: int = 3, slug: str = "open_hand", **kw) -> dict:
    start = datetime.now(UTC) - timedelta(hours=1)
    d = {
        "id": str(uuid.uuid4()),
        "exercise_slug": slug,
        "exercise_version": 1,
        "side": "right",
        "framing": "close_up",
        "started_at": iso(start),
        "ended_at": iso(start + timedelta(minutes=2)),
        "reps_completed": n_reps,
        "reps_partial": 0,
        "reps_aborted": 0,
        "summary": {},
        "reps": [rep(i) for i in range(n_reps)],
    }
    d.update(kw)
    return d


def session(
    n_attempts: int = 1,
    n_reps: int = 3,
    *,
    updated: datetime | None = None,
    started: datetime | None = None,
    **kw,
) -> dict:
    start = started or datetime.now(UTC) - timedelta(hours=1)
    d = {
        "id": str(uuid.uuid4()),
        "started_at": iso(start),
        "ended_at": iso(start + timedelta(minutes=10)),
        "client_updated_at": iso(updated or start + timedelta(minutes=10)),
        "device": {"platform": "test", "delegate": "CPU", "fps": 15},
        "model_versions": {"tasks_vision": "1.3.0"},
        "attempts": [attempt(n_reps) for _ in range(n_attempts)],
    }
    d.update(kw)
    return d


def symptom(**kw) -> dict:
    d = {
        "id": str(uuid.uuid4()),
        "context": "post_session",
        "pain": 2,
        "fatigue": 3,
        "red_flags": [],
        "recorded_at": iso(datetime.now(UTC) - timedelta(minutes=5)),
    }
    d.update(kw)
    return d


def calibration(**kw) -> dict:
    d = {
        "id": str(uuid.uuid4()),
        "exercise_slug": "open_hand",
        "side": "right",
        "kind": "range",
        "framing": "close_up",
        "values": {"lo": 0.2, "hi": 0.6},
        "recorded_at": iso(datetime.now(UTC)),
    }
    d.update(kw)
    return d


def assessment(**kw) -> dict:
    d = {
        "id": str(uuid.uuid4()),
        "kind": "face",
        "data": {"asymmetry": 0.1},
        "summary_score": 0.1,
        "recorded_at": iso(datetime.now(UTC)),
    }
    d.update(kw)
    return d


def personal_model(**kw) -> dict:
    d = {
        "exercise_slug": "open_hand",
        "side": "right",
        "n_reps": 20,
        "metrics": {"auc_loo": 0.95},
        "model": {
            "features": ["a", "b"],
            "median": [0.1, 0.2],
            "mean": [0.1, 0.2],
            "std": [1.0, 1.0],
            "w": [0.5, -0.2],
            "b": 0.1,
            "abstain": 0.15,
            "n": [10, 10],
        },
    }
    d.update(kw)
    return d
