"""BM-COMP-CUES (Block 09): precision/recall of REGAIN's 2D compensation cues on TRSP, leave-one-subject-out.

The app sees the person from the front with an ordinary camera, so Kinect joints are projected to 2D image
coordinates (front camera 2.5 m away: u = x/(z+2.5), v = -y/(z+2.5)) before running the exact cue logic of the app (bench/comp_monitor.py, twin
of packages/vision/src/compensation.ts). Baseline = the first 30 frames of each trial (the person at rest, as in the
app's calibration). The only learned parameters are the global threshold multiplier k and per-cue minimums, chosen on
the OTHER subjects (LOSO grid search maximising mean F1) and applied to the held-out subject.

Labels per frame: 1 none, 2 shoulder elevation (→ hiking), 3 trunk rotation (→ rotation), 4 trunk forward lean (→ lean).
All three cues are evaluated (rotation is off in the app; reported to justify that).
Usage: .venv/bin/python bench/bm_comp_cues.py
"""
from __future__ import annotations

import itertools
import json
from pathlib import Path

import numpy as np
import pandas as pd

from comp_monitor import KINDS, Monitor

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "references/datasets/trsp/data_new"
OUT = ROOT / "docs/benchmark/results/bm_comp_cues"
SH_L, SH_R, HEAD = 4, 8, 3
LABEL = {2: "hiking", 3: "rotation", 4: "lean"}
BASE = 30
FPS = 30.0
CAMERA_M = 2.5


def load(d: Path):
    xyz = pd.read_csv(d / "Joint_Positions.csv", header=None).to_numpy(np.float64)
    lab = pd.read_csv(d / "Labels.csv", header=None).to_numpy().ravel().astype(int)
    T = len(xyz) // 25
    xyz = xyz[: T * 25].reshape(T, 25, 3)
    n = min(T, len(lab))
    xyz, lab = xyz[:n], lab[:n]
    # TRSP joints are body-centred (z ≈ 0 at the trunk; leaning forward lowers z by 0.5–0.8 m), so the Kinect sat on
    # the -z side. Simulate a front camera 2.5 m away (typical phone/laptop distance for upper-body framing).
    depth = xyz[..., 2] + CAMERA_M
    uv = np.stack([xyz[..., 0] / depth, -xyz[..., 1] / depth], -1)  # perspective 2D image coordinates, y down
    return uv, lab


def run(uv, side, k, min_abs, enabled=KINDS):
    m = Monitor(k=k, min_abs=min_abs, enabled=enabled)
    for i in range(min(BASE, len(uv))):
        m.add_baseline(uv[i, SH_L], uv[i, SH_R], uv[i, HEAD])
    if not m.finish_baseline():
        return None
    return [m.push(uv[i, SH_L], uv[i, SH_R], uv[i, HEAD], i * 1000 / FPS) for i in range(len(uv))]


def trials():
    out = []
    for subj in sorted(p for p in DATA.iterdir() if p.is_dir()):
        for t in sorted(p for p in subj.iterdir() if p.is_dir()):
            uv, lab = load(t)
            if len(lab) > BASE + 5:
                out.append(dict(subject=subj.name, trial=t.name, side="left" if t.name.endswith("_L") else "right", uv=uv, lab=lab))
    return out


def counts(ts, k, min_abs):
    c = {kind: dict(tp=0, fp=0, fn=0) for kind in (*KINDS, "any")}
    for t in ts:
        cues = run(t["uv"], t["side"], k, min_abs)
        if cues is None:
            continue
        for i, cue in enumerate(cues):
            if i < BASE:
                continue
            truth = LABEL.get(int(t["lab"][i]))
            for kind in KINDS:
                pred, real = cue[kind], truth == kind
                c[kind]["tp"] += pred and real; c[kind]["fp"] += pred and not real; c[kind]["fn"] += real and not pred
            anyp, anyr = any(cue.values()), truth is not None
            c["any"]["tp"] += anyp and anyr; c["any"]["fp"] += anyp and not anyr; c["any"]["fn"] += anyr and not anyp
    return c


def prf(c):
    p = c["tp"] / (c["tp"] + c["fp"]) if c["tp"] + c["fp"] else float("nan")
    r = c["tp"] / (c["tp"] + c["fn"]) if c["tp"] + c["fn"] else float("nan")
    f = 2 * p * r / (p + r) if p == p and r == r and p + r else 0.0
    return p, r, f


GRID_K = [2.0, 3.0, 4.0, 6.0, 8.0]
GRID_MIN = [0.03, 0.05, 0.08, 0.12, 0.2]


def main():
    ts = trials()
    subjects = sorted({t["subject"] for t in ts})
    total = {kind: dict(tp=0, fp=0, fn=0) for kind in (*KINDS, "any")}
    by_group = {g: {kind: dict(tp=0, fp=0, fn=0) for kind in (*KINDS, "any")} for g in ("patients", "healthy")}
    chosen = {}
    for s in subjects:
        train = [t for t in ts if t["subject"] != s]
        test = [t for t in ts if t["subject"] == s]
        best = None
        for k, mn in itertools.product(GRID_K, GRID_MIN):
            min_abs = dict(lean=mn, hiking=mn, rotation=mn)
            c = counts(train, k, min_abs)
            score = np.nanmean([prf(c[kind])[2] for kind in KINDS])
            if best is None or score > best[0]:
                best = (score, k, min_abs)
        chosen[s] = dict(k=best[1], min_abs=best[2])
        c = counts(test, best[1], best[2])
        g = "patients" if s.startswith("P") else "healthy"
        for kind in c:
            for m in ("tp", "fp", "fn"):
                total[kind][m] += c[kind][m]; by_group[g][kind][m] += c[kind][m]
        print(s, {k: tuple(round(x, 2) for x in prf(c[k])) for k in c}, "k", best[1], "min", best[2]["lean"])
    def clean(o):
        return {k: clean(v) for k, v in o.items()} if isinstance(o, dict) else (int(o) if isinstance(o, np.integer) else o)
    total = clean(total); by_group = clean(by_group)
    res = {grp: {kind: dict(zip(("precision", "recall", "f1"), [round(x, 3) for x in prf(v)]), **v) for kind, v in d.items()}
           for grp, d in (("all", total), *by_group.items())}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "summary.json").write_text(json.dumps(dict(
        protocol="LOSO; 2D projection of Kinect joints; per-trial resting baseline (first 30 frames); k and minimums tuned on other subjects",
        frames_at=FPS, results=res, chosen=chosen), indent=1))
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
