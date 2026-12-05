"""Export landmarks of every clip of the 4 exercises (1 lift object, 2 extend elbow, 3 lift wrist, 4 open hand) for the TS golden test.

The TS engine (packages/vision) is run on these real recordings to check that it tells complete from incomplete
repetitions (Block 08 acceptance). Derived landmarks only (no video); written to the git-ignored ml/cache.
Usage: .venv/bin/python bench/export_golden_hand.py
"""
from __future__ import annotations

import gzip
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "ml/cache/landmarks/full"
OUT = ROOT / "ml/cache/golden/hand_clips.json.gz"
POSE_IDX = [11, 12, 13, 14, 15, 16, 23, 24]


def fl(a: np.ndarray) -> list:
    return [None if not np.isfinite(v) else round(float(v), 4) for v in a.ravel()]


def main() -> None:
    clips = []
    for f in sorted(CACHE.glob("*.npz")):
        ex = int(f.stem.split("_")[1])
        if ex not in (1, 2, 3, 4):
            continue
        d = np.load(f)
        labels = [[{0: "Left", 1: "Right"}.get(int(x)) for x in row] for row in d["hand_label"]]  # 0=Left 1=Right -1=none
        clips.append(dict(
            clip=f.stem, subject=f.stem.split("_")[0], exercise=ex, complete=f.stem.endswith("__C"),
            t_ms=[int(x) for x in d["t_ms"]], pose=fl(d["pose"][:, POSE_IDX][..., [0, 1, 3]]),
            hands=fl(d["hands"][..., :2]), labels=labels,
        ))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT, "wt") as fh:
        json.dump(dict(version=1, pose_idx=POSE_IDX, clips=clips), fh)
    print(f"wrote {len(clips)} clips -> {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
