"""Export compact landmark series of the upper-limb exercise videos for BM-AOT-1 (bm_aot1.ts runs the app's TS code).

Per clip: subject, exercise, completeness label (folder), moving side (largest wrist motion, as in bm_exercise_videos),
t_ms, the 8 pose points REGAIN uses (x, y, visibility) and up to two hands (21 x/y) with MediaPipe handedness.
Output (git-ignored cache): ml/cache/aot_series.json.gz

Usage: .venv/bin/python bench/export_aot_series.py
"""
from __future__ import annotations

import gzip
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "ml/cache/landmarks/full"
OUT = ROOT / "ml/cache/aot_series.json.gz"
POSE_IDX = [11, 12, 13, 14, 15, 16, 23, 24]
WR = (15, 16)


def r3(a):
    return [None if not np.isfinite(v) else round(float(v), 3) for v in np.asarray(a).ravel()]


def main() -> None:
    clips = []
    for fp in sorted(CACHE.glob("*.npz")):
        base, lab = fp.stem.split("__")
        s, e, _c, r = (int(x) for x in base.split("_"))
        d = np.load(fp)
        p = d["pose"]
        side = int(np.argmax([np.nanstd(p[:, WR[k], 1]) + np.nanstd(p[:, WR[k], 0]) for k in (0, 1)]))
        clips.append(dict(
            clip=fp.stem, subject=s, exercise=e, complete=lab == "C", side="left" if side == 0 else "right",
            t_ms=[int(t) for t in d["t_ms"]],
            pose=r3(p[:, POSE_IDX][:, :, [0, 1, 3]]),
            hands=r3(d["hands"][:, :, :, :2]),
            hand_label=[int(v) for v in d["hand_label"].ravel()],
        ))
    OUT.write_bytes(gzip.compress(json.dumps(clips, separators=(",", ":")).encode()))
    print(f"{len(clips)} clips -> {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
