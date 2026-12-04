"""BM-HAND-2 / BM-POSE-2 (+ BM-PERS-1 on webcam data): complete vs incomplete repetition from webcam landmarks.

Input: landmark caches from extract_landmarks.py (ml/cache/landmarks/<variant>/*.npz).
Cache name SS_EE_CC_RR__C|I (label from folder; CC in filenames is wrong for 10 clips): subject, exercise (01 lift object, 02 extend elbow, 03 lift wrist, 04 open hand),
completeness (01 complete, 00 incomplete), repetition. Each clip is one attempt.

Per clip we compute kinematic signals for the more-moving arm (pose) and the detected hand, then summarise them
(range, p95-p5, max, mean speed, smoothness proxies, detection rates). Methods per exercise:
  RULE      one primary metric per exercise; threshold = Youden J on training folds
  POP       logistic regression on all features, leave-one-subject-out (never sees the test subject)
  PERSONAL  logistic regression trained ONLY on the test subject's other clips (leave-one-clip-out)
  BLEND     POP training data + the subject's other clips up-weighted x10
Metrics: AUC and balanced accuracy, pooled over out-of-fold predictions; per-subject AUC mean.

Usage: .venv/bin/python bench/bm_exercise_videos.py --variant full
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, roc_auc_score, roc_curve
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "ml/cache/landmarks"
OUT = ROOT / "docs/benchmark/results/bm_exercise_videos"
EX = {1: "lift_object", 2: "extend_elbow", 3: "lift_wrist", 4: "open_hand"}
PRIMARY = {1: "wrist_rise_rng", 2: "elbow_rng", 3: "wrist_ext_rng", 4: "open_rng"}
# MediaPipe pose indices
SH, EL, WR, HIP = (11, 12), (13, 14), (15, 16), (23, 24)


def ang(a, b, c):
    """Angle at b (degrees) for (T,2) arrays."""
    v1, v2 = a - b, c - b
    cos = (v1 * v2).sum(1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1) + 1e-9)
    return np.degrees(np.arccos(np.clip(cos, -1, 1)))


def rng(x):
    x = x[np.isfinite(x)]
    return float(np.percentile(x, 95) - np.percentile(x, 5)) if len(x) > 5 else np.nan


def smooth(x, k=5):
    x = pd.Series(x).interpolate(limit_direction="both").to_numpy()
    return np.convolve(x, np.ones(k) / k, mode="same") if np.isfinite(x).all() else x


def clip_features(d) -> dict:
    p = d["pose"][..., :2].astype(np.float64)           # (T,33,2) image coords
    vis = d["pose"][..., 3]
    h = d["hands"][..., :2].astype(np.float64)          # (T,2,21,2)
    T = len(p)
    f = dict(n_frames=T, pose_det=float(np.mean(np.isfinite(p[:, SH[0], 0]))),  # pose is detected as a whole
             hand_det=float(np.mean(np.isfinite(h[:, 0, 0, 0]))))
    # scale: shoulder width (median), fallback to torso height
    sw = np.nanmedian(np.linalg.norm(p[:, SH[0]] - p[:, SH[1]], axis=1))
    scale = sw if np.isfinite(sw) and sw > 1e-3 else 0.2
    # choose the arm whose wrist moves more
    side = int(np.argmax([np.nanstd(p[:, WR[s], 1]) + np.nanstd(p[:, WR[s], 0]) for s in (0, 1)]))
    sh, el, wr = p[:, SH[side]], p[:, EL[side]], p[:, WR[side]]
    hip = p[:, HIP[side]]
    elbow = ang(sh, el, wr)
    shoulder_flex = ang(hip, sh, el)
    wrist_rise = (sh[:, 1] - wr[:, 1]) / scale             # + when wrist above shoulder
    f |= dict(side=side, elbow_rng=rng(elbow), elbow_max=float(np.nanpercentile(elbow, 95)) if np.isfinite(elbow).any() else np.nan,
              shflex_rng=rng(shoulder_flex), shflex_max=float(np.nanpercentile(shoulder_flex, 95)) if np.isfinite(shoulder_flex).any() else np.nan,
              wrist_rise_rng=rng(wrist_rise), wrist_rise_max=float(np.nanpercentile(wrist_rise, 95)) if np.isfinite(wrist_rise).any() else np.nan,
              arm_vis=float(np.nanmean(vis[:, [SH[side], EL[side], WR[side]]])) if np.isfinite(vis).any() else 0.0)
    # trunk displacement (compensation proxy): mid-shoulder horizontal drift relative to start
    mid = (p[:, SH[0]] + p[:, SH[1]]) / 2
    if np.isfinite(mid).any():
        start = np.nanmedian(mid[: max(5, T // 10)], axis=0)
        f["trunk_disp_max"] = float(np.nanmax(np.linalg.norm(mid - start, axis=1)) / scale)
    else:
        f["trunk_disp_max"] = np.nan
    # wrist speed / smoothness proxy
    w = np.column_stack([smooth(wr[:, 0]), smooth(wr[:, 1])]) / scale
    v = np.linalg.norm(np.diff(w, axis=0), axis=1) if T > 2 else np.array([np.nan])
    f["wrist_speed_mean"] = float(np.nanmean(v)) if np.isfinite(v).any() else np.nan
    f["wrist_n_peaks"] = float(np.sum((v[1:-1] > v[:-2]) & (v[1:-1] > v[2:]) & (v[1:-1] > np.nanmean(v)))) if len(v) > 3 else np.nan
    # hand: pick the hand slot with more detections; openness & wrist extension
    k = int(np.argmax([np.isfinite(h[:, s, 0, 0]).sum() for s in (0, 1)]))
    hk = h[:, k]
    palm = np.linalg.norm(hk[:, 9] - hk[:, 0], axis=1) + 1e-9
    tips = hk[:, [8, 12, 16, 20]]
    open_ = np.linalg.norm(tips - hk[:, [0]], axis=2).mean(1) / palm
    spread = np.linalg.norm(np.diff(tips, axis=1), axis=2).mean(1) / palm
    thumb_pinky = np.linalg.norm(hk[:, 4] - hk[:, 20], axis=1) / palm
    wrist_ext = ang(el, wr, hk[:, 9])                       # forearm vs hand (pose elbow, pose wrist, hand MCP3)
    f |= dict(open_rng=rng(open_), open_max=float(np.nanpercentile(open_, 95)) if np.isfinite(open_).any() else np.nan,
              spread_rng=rng(spread), thumb_pinky_rng=rng(thumb_pinky), wrist_ext_rng=rng(wrist_ext),
              wrist_ext_min=float(np.nanpercentile(wrist_ext, 5)) if np.isfinite(wrist_ext).any() else np.nan)
    f["pose_ms"] = float(np.mean(d["pose_ms"]))
    f["hand_ms"] = float(np.mean(d["hand_ms"]))
    return f


def load(variant: str) -> pd.DataFrame:
    rows = []
    for fp in sorted((CACHE / variant).glob("*.npz")):
        base, lab = fp.stem.split("__")
        s, e, _c, r = (int(x) for x in base.split("_"))   # filename completeness code is unreliable; use folder label
        d = np.load(fp)
        rows.append(dict(clip=fp.stem, subject=s, exercise=e, y=int(lab == "C"), rep=r, **clip_features(d)))
    return pd.DataFrame(rows)


def youden(y, s):
    fpr, tpr, thr = roc_curve(y, s)
    return thr[np.argmax(tpr - fpr)]


def lr():
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=3000, C=0.5, class_weight="balanced"))


def evaluate(df: pd.DataFrame) -> dict:
    feats = [c for c in df.columns if c not in ("clip", "subject", "exercise", "y", "rep", "side", "pose_ms", "hand_ms", "n_frames")]
    res = {}
    for e, name in EX.items():
        d = df[df.exercise == e].reset_index(drop=True)
        X = d[feats].to_numpy(np.float64)
        med = np.nanmedian(X, axis=0)
        X = np.where(np.isfinite(X), X, med)
        X = np.nan_to_num(X)
        y = d.y.to_numpy()
        s = d.subject.to_numpy()
        prim = d[PRIMARY[e]].fillna(d[PRIMARY[e]].median()).to_numpy()
        out = {m: np.full(len(y), np.nan) for m in ("RULE", "POP", "PERSONAL", "BLEND")}
        rule_pred = np.full(len(y), np.nan)
        for subj in np.unique(s):
            te, tr = s == subj, s != subj
            thr = youden(y[tr], prim[tr])
            out["RULE"][te] = prim[te]
            rule_pred[te] = prim[te] >= thr
            out["POP"][te] = lr().fit(X[tr], y[tr]).predict_proba(X[te])[:, 1]
            idx = np.where(te)[0]
            for i in idx:  # leave-one-clip-out within subject
                own = np.setdiff1d(idx, [i])
                if len(np.unique(y[own])) < 2:
                    continue
                out["PERSONAL"][i] = lr().fit(X[own], y[own]).predict_proba(X[[i]])[:, 1][0]
                Xb = np.vstack([X[tr], X[own]])
                yb = np.concatenate([y[tr], y[own]])
                wb = np.concatenate([np.ones(tr.sum()), np.full(len(own), 10.0)])
                m = lr()
                m.fit(Xb, yb, logisticregression__sample_weight=wb)
                out["BLEND"][i] = m.predict_proba(X[[i]])[:, 1][0]
        r = dict(n_clips=int(len(y)), n_subjects=int(len(np.unique(s))), primary_metric=PRIMARY[e],
                 pose_detect_rate=float(d.pose_det.mean()), hand_detect_rate=float(d.hand_det.mean()))
        for m, sc in out.items():
            ok = np.isfinite(sc)
            per_subj = [roc_auc_score(y[(s == q) & ok], sc[(s == q) & ok]) for q in np.unique(s)
                        if len(np.unique(y[(s == q) & ok])) == 2]
            if not ok.any():
                r[m] = dict(auc=None, bal_acc=None, per_subject_auc_mean=None, coverage=0.0)
                continue
            pred = (rule_pred[ok] > 0.5) if m == "RULE" else (sc[ok] > 0.5)
            r[m] = dict(auc=float(roc_auc_score(y[ok], sc[ok])) if len(np.unique(y[ok])) == 2 else None,
                        bal_acc=float(balanced_accuracy_score(y[ok], pred.astype(int))),
                        per_subject_auc_mean=float(np.mean(per_subj)) if per_subj else None, coverage=float(ok.mean()))
        res[name] = r
    return res


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", default="full")
    a = ap.parse_args()
    df = load(a.variant)
    OUT.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT / f"features_{a.variant}.csv", index=False)
    res = evaluate(df)
    res["runtime_ms_per_frame_cpu"] = dict(pose=float(df.pose_ms.mean()), hand=float(df.hand_ms.mean()))
    (OUT / f"summary_{a.variant}.json").write_text(json.dumps(res, indent=2))
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
