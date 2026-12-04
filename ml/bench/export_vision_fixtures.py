"""Export golden-test fixtures for packages/vision from the landmark cache.

For a few clips per exercise (both labels, several subjects) we export the landmarks the TS engine needs, rounded to
4 decimals, plus the expected clip features computed by the *same* Python function used in the benchmark
(bm_exercise_videos.clip_features) on the *rounded* data. The TS implementation must reproduce these values: this is
the "same code path" guarantee between the offline benchmark and the live browser engine.

Fixtures are derived numeric landmarks (no video, no faces). Output: packages/vision/test/fixtures/clips.json.gz

Usage: .venv/bin/python bench/export_vision_fixtures.py [--per-class 2]
"""
from __future__ import annotations

import argparse
import gzip
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from bm_exercise_videos import clip_features  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "ml/cache/landmarks/full"
OUT = ROOT / "packages/vision/test/fixtures/clips.json.gz"
POSE_IDX = [11, 12, 13, 14, 15, 16, 23, 24]
FEATURES = ["side", "elbow_rng", "elbow_max", "shflex_rng", "shflex_max", "wrist_rise_rng", "wrist_rise_max", "arm_vis",
            "trunk_disp_max", "wrist_speed_mean", "wrist_n_peaks", "open_rng", "open_max", "spread_rng",
            "thumb_pinky_rng", "wrist_ext_rng", "wrist_ext_min", "pose_det", "hand_det"]


def r4(a: np.ndarray) -> np.ndarray:
    return np.round(a.astype(np.float64), 4)


def to_json_list(a: np.ndarray):
    return [None if not np.isfinite(v) else float(v) for v in a.ravel()]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=2)
    a = ap.parse_args()
    files = sorted(CACHE.glob("*.npz"))
    chosen = []
    for ex in (1, 2, 3, 4):
        for lab in ("C", "I"):
            cand = [f for f in files if f.stem.split("_")[1] == f"{ex:02d}" and f.stem.endswith(f"__{lab}")]
            subjects = sorted({f.stem.split("_")[0] for f in cand})
            for s in subjects[: a.per_class]:  # different subjects per class
                chosen.append(next(f for f in cand if f.stem.startswith(s)))
    clips = []
    for f in chosen:
        d = np.load(f)
        pose = r4(d["pose"])  # (T,33,4)
        hands = r4(d["hands"][..., :2])  # (T,2,21,2)
        # Rebuild arrays with only exported landmarks so expected values reflect exactly what TS receives.
        pose_full = np.full_like(pose, np.nan)
        pose_full[:, POSE_IDX] = pose[:, POSE_IDX]
        expected = clip_features(dict(pose=pose_full, hands=np.concatenate([hands, np.zeros_like(hands[..., :1])], -1),
                                      pose_ms=d["pose_ms"], hand_ms=d["hand_ms"]))
        clips.append(dict(
            clip=f.stem, exercise=int(f.stem.split("_")[1]), complete=f.stem.endswith("__C"),
            t_ms=[int(x) for x in d["t_ms"]],
            pose_idx=POSE_IDX,
            pose=to_json_list(pose[:, POSE_IDX, :][..., [0, 1, 3]]),     # T*8*3: x, y, visibility
            hands=to_json_list(hands),                                     # T*2*21*2
            expected={k: (None if not np.isfinite(expected[k]) else float(expected[k])) for k in FEATURES},
        ))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT, "wt") as fh:
        json.dump(dict(version=1, source="upper-limb exercise videos via MediaPipe 1.3.0 pose_full + hand", clips=clips), fh)
    print(f"wrote {len(clips)} clips -> {OUT} ({OUT.stat().st_size/1024:.0f} KiB)")


if __name__ == "__main__":
    main()
