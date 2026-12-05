"""Parity fixture: a few TRSP trials (2D shoulders + head, front-camera projection) with the cues produced by the
Python monitor, so packages/vision/test/compensation.test.ts can check the TS monitor is identical.
Usage: .venv/bin/python bench/export_comp_parity.py
"""
import json
from pathlib import Path

from bm_comp_cues import BASE, FPS, HEAD, SH_L, SH_R, load
from comp_monitor import DEFAULTS, Monitor

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "references/datasets/trsp/data_new"
OUT = ROOT / "packages/vision/test/fixtures/comp_parity.json"
TRIALS = [("H01", "Rch_Fwr_Bck_LnFwr_L"), ("H03", "Rch_Fwr_Bck_ShElev_R"), ("P04", sorted(p.name for p in (DATA / "P04").iterdir())[0])]


def main():
    cases = []
    for subj, trial in TRIALS:
        uv, lab = load(DATA / subj / trial)
        pts = [[round(float(v), 5) for v in (*uv[i, SH_L], *uv[i, SH_R], *uv[i, HEAD])] for i in range(len(uv))]
        m = Monitor(enabled=("lean", "hiking", "rotation"))
        for p in pts[:BASE]:
            m.add_baseline(p[0:2], p[2:4], p[4:6])
        m.finish_baseline()
        cues = [m.push(p[0:2], p[2:4], p[4:6], i * 1000 / FPS) for i, p in enumerate(pts)]
        cases.append(dict(trial=f"{subj}/{trial}", base_frames=BASE, fps=FPS, points=pts,
                          cues=[[c["lean"], c["hiking"], c["rotation"]] for c in cues], thr=m.base["thr"]))
    OUT.write_text(json.dumps(dict(defaults=DEFAULTS, cases=cases)))
    print(f"wrote {len(cases)} cases -> {OUT} ({OUT.stat().st_size // 1024} KiB)")


if __name__ == "__main__":
    main()
