"""BM-FACE-1: does facial asymmetry from MediaPipe landmarks/blendshapes separate stroke from non-stroke faces on a
public image set, when evaluation does not leak the same person (or the same photo) into train and test?

Data: Kaggle "Annotated Facial Images for Stroke Classification" (Elhanashy, CC BY-SA 4.0), shipped inside the
StrokeCare repo (2,500 non-stroke, 1,249 stroke). There are no person IDs, so pseudo-subjects are built by grouping
near-duplicate images (perceptual dHash, Hamming ≤ 12, union-find): augmented copies and frames of the same photo end
up in the same group. Reported: random 5-fold (leaky, as most repos do) vs GroupKFold by pseudo-subject.
Quality guard: images with |yaw| > 0.25 IOD (turned head) are excluded from the "frontal" analysis.

Usage: .venv/bin/python bench/bm_face1.py
"""
from __future__ import annotations

import json
from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from face_features import FEATURES, features

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "references/repos/Facial-Stroke-Recognition-main/backend/ml_pipeline/dataset"
CACHE = ROOT / "ml/cache/face1.npz"
OUT = ROOT / "docs/benchmark/results/bm_face1"
YAW_MAX = 0.25


def dhash(img: Image.Image, n: int = 8) -> int:
    g = np.asarray(img.convert("L").resize((n + 1, n), Image.BILINEAR), dtype=np.int16)
    bits = (g[:, 1:] > g[:, :-1]).ravel()
    return int("".join("1" if b else "0" for b in bits), 2)


def extract():
    if CACHE.exists():
        d = np.load(CACHE, allow_pickle=True)
        return d["rows"].tolist()
    lm = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(ROOT / "ml/models/face_landmarker.task")),
        output_face_blendshapes=True, num_faces=2, running_mode=vision.RunningMode.IMAGE))
    rows = []
    for label, folder in ((0, "NonStroke"), (1, "Stroke")):
        for f in sorted((DATA / folder).glob("*.jpg")):
            img = Image.open(f).convert("RGB")
            w, h = img.size
            r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(img)))
            row = dict(file=f"{folder}/{f.name}", label=label, w=w, h=h, faces=len(r.face_landmarks), hash=dhash(img))
            if r.face_landmarks:
                pts = np.array([[p.x, p.y] for p in r.face_landmarks[0]])
                bl = {c.category_name: c.score for c in r.face_blendshapes[0]} if r.face_blendshapes else None
                row.update(features(pts, w / h, bl))
            rows.append(row)
    np.savez(CACHE, rows=np.array(rows, dtype=object))
    return rows


def pseudo_subjects(hashes: list[int], thr: int = 12) -> np.ndarray:
    n = len(hashes)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    H = np.array(hashes, dtype=np.uint64)
    for i in range(n):
        x = np.bitwise_xor(H[i + 1:], H[i])
        d = np.array([bin(int(v)).count("1") for v in x]) if len(x) else np.array([])
        for j in np.nonzero(d <= thr)[0]:
            a, b = find(i), find(i + 1 + int(j))
            if a != b:
                parent[a] = b
    return np.array([find(i) for i in range(n)])


def evaluate(X, y, groups, name):
    out = {}
    model = make_pipeline(StandardScaler(), LogisticRegression(C=1.0, class_weight="balanced", max_iter=2000))
    for split, cv in (("random_5fold", StratifiedKFold(5, shuffle=True, random_state=0)), ("group_5fold", GroupKFold(5))):
        pred = np.zeros(len(y))
        for tr, te in (cv.split(X, y) if split.startswith("random") else cv.split(X, y, groups)):
            pred[te] = model.fit(X[tr], y[tr]).predict_proba(X[te])[:, 1]
        out[split] = round(float(roc_auc_score(y, pred)), 3)
    # Rule baseline (no training): sum of z-scored asymmetry indices.
    z = (X - X.mean(0)) / (X.std(0) + 1e-9)
    out["rule_sum_z"] = round(float(roc_auc_score(y, z.sum(1))), 3)
    model.fit(X, y)
    out["coef"] = {f: round(float(c), 3) for f, c in zip(FEATURES, model[-1].coef_[0])}
    out["per_feature_auc"] = {f: round(float(roc_auc_score(y, X[:, i])), 3) for i, f in enumerate(FEATURES)}
    print(name, json.dumps({k: v for k, v in out.items() if k != "coef"}))
    return out


def main():
    rows = extract()
    ok = [r for r in rows if r["faces"] >= 1 and np.isfinite(r.get("bs_smile", np.nan))]
    print(f"images {len(rows)}, face found {len(ok)}, multiple faces {sum(r['faces'] > 1 for r in rows)}")
    groups_all = pseudo_subjects([r["hash"] for r in ok])
    y = np.array([r["label"] for r in ok])
    X = np.array([[r[f] for f in FEATURES] for r in ok])
    yaw = np.array([r["yaw"] for r in ok])
    n_groups = len(set(groups_all))
    print(f"pseudo-subjects {n_groups} (largest {np.bincount(np.unique(groups_all, return_inverse=True)[1]).max()})")
    res = dict(images=len(rows), with_face=len(ok), pseudo_subjects=n_groups,
               all=evaluate(X, y, groups_all, "all"))
    fr = np.abs(yaw) <= YAW_MAX
    res["frontal"] = dict(n=int(fr.sum()), **evaluate(X[fr], y[fr], groups_all[fr], "frontal"))
    res["yaw_auc_confound"] = round(float(roc_auc_score(y, np.abs(yaw))), 3)
    # Source-bias check: image properties alone (no face information).
    sat, asp = [], []
    for r in ok:
        a = np.asarray(Image.open(DATA / r["file"]).convert("RGB").resize((32, 32)), float)
        sat.append((a.max(2) - a.min(2)).mean()); asp.append(r["w"] / r["h"])
    C = np.column_stack([sat, asp, [r["w"] for r in ok], [r["h"] for r in ok]])
    model = make_pipeline(StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=2000))
    pred = np.zeros(len(y))
    for tr, te in GroupKFold(5).split(C, y, groups_all):
        pred[te] = model.fit(C[tr], y[tr]).predict_proba(C[te])[:, 1]
    res["image_properties_only_group_auc"] = round(float(roc_auc_score(y, pred)), 3)
    print("image-properties-only AUC (source bias):", res["image_properties_only_group_auc"])
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "summary.json").write_text(json.dumps(res, indent=1))
    print("yaw-only AUC (confound check):", res["yaw_auc_confound"])


if __name__ == "__main__":
    main()
