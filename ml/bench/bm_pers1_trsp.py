"""BM-PERS-1: do per-patient (therapist-labelled) models beat population models and rules for compensation detection?

Data: Toronto Rehab Stroke Pose (Kinect v2, 25 joints), references/datasets/trsp/data_new (robot/ duplicate excluded).
Labels per frame: 1 none, 2 shoulder elevation, 3 trunk rotation, 4 trunk forward lean. Target here: any compensation.

Evaluation unit: a held-out trial of a stroke patient (P01-P09). Patients without any compensation frames cannot yield an
AUC and are reported but excluded from the mean. For each evaluable patient p and each of its trials t (test):
  RULE      score = max of z-scored baseline-relative indicators (first 30 frames of the trial = neutral), no training
  POP       HistGradientBoosting trained on all OTHER subjects (healthy + other patients), never on p
  PERSONAL  same model class trained only on p's OTHER trials (therapist-labelled reps of this patient)
  BLEND     trained on other subjects + p's other trials, with p's frames up-weighted (x20)
AUC is computed per test trial when both classes are present, averaged per patient, then across patients with a
patient-level bootstrap 95% CI.

Usage: .venv/bin/python bench/bm_pers1_trsp.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "references/datasets/trsp/data_new"
OUT = ROOT / "docs/benchmark/results/bm_pers1"
J = dict(spine_base=0, spine_mid=1, neck=2, head=3, sh_l=4, el_l=5, wr_l=6, sh_r=8, el_r=9, wr_r=10, spine_sh=20)
BASE_FRAMES = 30
RNG = np.random.default_rng(42)


def load_trial(d: Path) -> tuple[np.ndarray, np.ndarray]:
    xyz = pd.read_csv(d / "Joint_Positions.csv", header=None).to_numpy(np.float64)
    lab = pd.read_csv(d / "Labels.csv", header=None).to_numpy().ravel().astype(int)
    T = len(xyz) // 25
    xyz = xyz[: T * 25].reshape(T, 25, 3)
    n = min(T, len(lab))
    return xyz[:n], lab[:n]


def angle(v: np.ndarray, a: int, b: int) -> np.ndarray:
    return np.degrees(np.arctan2(v[:, a], v[:, b]))


def features(xyz: np.ndarray) -> np.ndarray:
    """Per-frame, causal, baseline-relative trunk/shoulder indicators (translation invariant)."""
    trunk = xyz[:, J["spine_sh"]] - xyz[:, J["spine_base"]]
    shl = xyz[:, J["sh_r"]] - xyz[:, J["sh_l"]]
    f = {
        "trunk_fwd": angle(trunk, 2, 1),          # sagittal tilt (z vs y)
        "trunk_lat": angle(trunk, 0, 1),          # lateral tilt (x vs y)
        "sh_rot": angle(shl, 2, 0),               # shoulder-line rotation in horizontal plane
        "sh_tilt": angle(shl, 1, 0),              # shoulder-line tilt (one shoulder up)
        "sh_l_elev": xyz[:, J["sh_l"], 1] - xyz[:, J["spine_sh"], 1],
        "sh_r_elev": xyz[:, J["sh_r"], 1] - xyz[:, J["spine_sh"], 1],
        "neck_sh_l": np.linalg.norm(xyz[:, J["neck"]] - xyz[:, J["sh_l"]], axis=1),
        "neck_sh_r": np.linalg.norm(xyz[:, J["neck"]] - xyz[:, J["sh_r"]], axis=1),
    }
    disp = xyz[:, J["spine_sh"]] - xyz[:BASE_FRAMES, J["spine_sh"]].mean(0)
    f.update(dx=disp[:, 0], dy=disp[:, 1], dz=disp[:, 2])
    F = np.column_stack(list(f.values()))
    base = F[:BASE_FRAMES].mean(0)
    D = F - base  # deviation from this trial's neutral start
    return np.column_stack([D, np.abs(D)])


def rule_score(X: np.ndarray) -> np.ndarray:
    absd = X[:, X.shape[1] // 2:]
    scale = absd[:BASE_FRAMES].std(0) + 1e-3
    return (absd / scale).max(1)


def load_all() -> list[dict]:
    trials = []
    for subj in sorted(p for p in DATA.iterdir() if p.is_dir()):
        for t in sorted(p for p in subj.iterdir() if p.is_dir()):
            xyz, lab = load_trial(t)
            if len(lab) <= BASE_FRAMES + 5:
                continue
            trials.append(dict(subject=subj.name, trial=t.name, X=features(xyz), y=(lab != 1).astype(int), lab=lab))
    return trials


def fit(Xs, ys, ws=None):
    m = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.08, max_leaf_nodes=15, random_state=42)
    m.fit(np.vstack(Xs), np.concatenate(ys), sample_weight=None if ws is None else np.concatenate(ws))
    return m


def auc(y, s):
    return roc_auc_score(y, s) if 0 < y.sum() < len(y) else np.nan


def main() -> None:
    trials = load_all()
    patients = sorted({t["subject"] for t in trials if t["subject"].startswith("P")})
    rows = []
    for p in patients:
        mine = [t for t in trials if t["subject"] == p]
        others = [t for t in trials if t["subject"] != p]
        pop = fit([t["X"] for t in others], [t["y"] for t in others])
        for t in mine:
            r = dict(patient=p, trial=t["trial"], n=len(t["y"]), pos=int(t["y"].sum()))
            r["RULE"] = auc(t["y"], rule_score(t["X"]))
            r["POP"] = auc(t["y"], pop.predict_proba(t["X"])[:, 1])
            train_p = [u for u in mine if u is not t]
            ytr = np.concatenate([u["y"] for u in train_p]) if train_p else np.array([])
            if train_p and 0 < ytr.sum() < len(ytr):
                per = fit([u["X"] for u in train_p], [u["y"] for u in train_p])
                r["PERSONAL"] = auc(t["y"], per.predict_proba(t["X"])[:, 1])
                bl = fit([u["X"] for u in others + train_p], [u["y"] for u in others + train_p],
                         [np.full(len(u["y"]), 20.0 if u["subject"] == p else 1.0) for u in others + train_p])
                r["BLEND"] = auc(t["y"], bl.predict_proba(t["X"])[:, 1])
            else:
                r["PERSONAL"] = r["BLEND"] = np.nan  # no labelled compensation in this patient's other trials
            rows.append(r)
    df = pd.DataFrame(rows)
    OUT.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT / "per_trial.csv", index=False)

    methods = ["RULE", "POP", "PERSONAL", "BLEND"]
    per_patient = df.groupby("patient")[methods].mean()
    summary = {}
    for m in methods:
        v = per_patient[m].dropna().to_numpy()
        boots = [np.mean(RNG.choice(v, len(v))) for _ in range(2000)] if len(v) else [np.nan]
        summary[m] = dict(mean_auc=float(np.mean(v)) if len(v) else None, n_patients=int(len(v)),
                          ci95=[float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))] if len(v) else None)
    # Paired comparison on patients where all four exist
    common = per_patient.dropna()
    summary["paired_patients"] = list(common.index)
    summary["paired_means"] = {m: float(common[m].mean()) for m in methods} if len(common) else {}
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2))
    print(per_patient.round(3).to_string())
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
