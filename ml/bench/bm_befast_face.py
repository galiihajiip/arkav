"""BM-BEFAST-FACE: thresholds for the one-shot face item of the BE-FAST self-check (Block 15).

No personal baseline exists for a first-time self-check, so the face item needs an absolute trigger. It is an
*escalation trigger only*: a value below it never means "no stroke" (the app never says so). We pick the trigger from the
NON-stroke distribution (frontal faces) so the false-alarm rate is bounded and known, and report the share of stroke
images above it. Same cached MediaPipe features as BM-FACE-1; same dataset caveats (source bias, no person IDs).
"""
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs/benchmark/results/bm_befast_face"
rows = np.load(ROOT / "ml/cache/face1.npz", allow_pickle=True)["rows"].tolist()
ok = [r for r in rows if r["faces"] >= 1 and np.isfinite(r.get("mouth_v", np.nan)) and abs(r["yaw"]) <= 0.25]
y = np.array([r["label"] for r in ok])
res = {"n_frontal": len(ok), "n_stroke": int(y.sum()), "n_nonstroke": int((1 - y).sum()), "features": {}}
for f in ("mouth_v", "bs_frown"):
    x = np.array([r[f] for r in ok])
    neg, pos = x[y == 0], x[y == 1]
    feat = {}
    for q in (90, 95, 97.5, 99):
        thr = float(np.percentile(neg, q))
        feat[f"p{q}"] = {"threshold": round(thr, 4), "false_alarm": round(float((neg > thr).mean()), 3),
                         "stroke_above": round(float((pos > thr).mean()), 3)}
    res["features"][f] = feat
# Combined rule used in the app: either feature above its non-stroke 95th percentile.
t_m, t_f = (float(np.percentile(np.array([r[f] for r in ok])[y == 0], 95)) for f in ("mouth_v", "bs_frown"))
m = np.array([r["mouth_v"] for r in ok]); fr = np.array([r["bs_frown"] for r in ok])
trig = (m > t_m) | (fr > t_f)
res["rule_either_p95"] = {"mouth_v": round(t_m, 4), "bs_frown": round(t_f, 4),
                          "false_alarm": round(float(trig[y == 0].mean()), 3), "stroke_above": round(float(trig[y == 1].mean()), 3)}
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "summary.json").write_text(json.dumps(res, indent=1))
print(json.dumps(res, indent=1))
