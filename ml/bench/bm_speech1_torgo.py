"""BM-SPEECH-1 baseline: dysarthria detection from language-agnostic acoustic features, leave-one-speaker-out.

Data: references/datasets/dysarthria-torgo-kaggle (TORGO-derived, English). 11 usable speakers (F04, M01 have no WAV).
Features per utterance (librosa, 16 kHz): MFCC 1-13 mean/std, delta-MFCC std, RMS mean/std/cv, ZCR mean, spectral
centroid/bandwidth/flatness mean, F0 (YIN) median/IQR/voiced ratio, pause ratio, onset rate (syllable-rate proxy), duration.
Models: logistic regression (standardised) and HistGradientBoosting. Each fold holds out ONE speaker entirely.
Metrics: utterance-level AUC / balanced accuracy over pooled out-of-fold predictions, and speaker-level accuracy
(mean probability per speaker > 0.5). Utterances are capped per speaker to limit dominance of large speakers.

Usage: .venv/bin/python bench/bm_speech1_torgo.py [--per-speaker 120]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import librosa
import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "references/datasets/dysarthria-torgo-kaggle/Dysarthria and Non Dysarthria/Dataset"
OUT = ROOT / "docs/benchmark/results/bm_speech1"
CACHE = ROOT / "ml/cache/speech_feats.parquet"


def feats(path: str) -> dict | None:
    try:
        y, sr = librosa.load(path, sr=16000, mono=True)
    except Exception:
        return None
    if len(y) < sr * 0.3:
        return None
    y, _ = librosa.effects.trim(y, top_db=35)
    if len(y) < sr * 0.2:
        return None
    mf = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
    d = {f"mfcc{i}_m": v for i, v in enumerate(mf.mean(1))}
    d |= {f"mfcc{i}_s": v for i, v in enumerate(mf.std(1))}
    d |= {f"dmfcc{i}_s": v for i, v in enumerate(librosa.feature.delta(mf).std(1))}
    rms = librosa.feature.rms(y=y)[0]
    d |= dict(rms_m=rms.mean(), rms_s=rms.std(), rms_cv=rms.std() / (rms.mean() + 1e-9),
              zcr=librosa.feature.zero_crossing_rate(y)[0].mean(),
              cent=librosa.feature.spectral_centroid(y=y, sr=sr)[0].mean(),
              bw=librosa.feature.spectral_bandwidth(y=y, sr=sr)[0].mean(),
              flat=librosa.feature.spectral_flatness(y=y)[0].mean())
    f0 = librosa.yin(y, fmin=60, fmax=400, sr=sr)
    voiced = rms > 0.3 * np.median(rms)
    f0v = f0[: len(voiced)][voiced[: len(f0)]] if voiced.any() else f0
    d |= dict(f0_med=np.median(f0v), f0_iqr=np.subtract(*np.percentile(f0v, [75, 25])),
              voiced_ratio=voiced.mean(), pause_ratio=1 - voiced.mean(),
              onset_rate=len(librosa.onset.onset_detect(y=y, sr=sr)) / (len(y) / sr), dur=len(y) / sr)
    return d


def build(per_speaker: int) -> pd.DataFrame:
    if CACHE.exists():
        return pd.read_parquet(CACHE)
    items = []
    rng = np.random.default_rng(42)
    for grp in sorted(p for p in DATA.iterdir() if p.is_dir()):
        label = 0 if "Non" in grp.name else 1
        for spk in sorted(p for p in grp.iterdir() if p.is_dir()):
            wavs = sorted(spk.rglob("*.wav"))
            if not wavs:
                continue
            pick = rng.choice(len(wavs), min(per_speaker, len(wavs)), replace=False)
            items += [(str(wavs[i]), spk.name, label) for i in pick]
    res = Parallel(n_jobs=6)(delayed(feats)(p) for p, _, _ in items)
    rows = [dict(r, path=p, speaker=s, y=l) for r, (p, s, l) in zip(res, items) if r is not None]
    df = pd.DataFrame(rows)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(CACHE)
    return df


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-speaker", type=int, default=120)
    a = ap.parse_args()
    df = build(a.per_speaker)
    X = df.drop(columns=["path", "speaker", "y"]).to_numpy(np.float64)
    X = np.nan_to_num(X)
    y = df["y"].to_numpy()
    spk = df["speaker"].to_numpy()
    models = {
        "logreg": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=0.3, class_weight="balanced")),
        "hgb": lambda: HistGradientBoostingClassifier(max_iter=200, learning_rate=0.05, class_weight="balanced", random_state=42),
    }
    summary = {"n_utterances": int(len(df)), "speakers": df.groupby("speaker")["y"].agg(["first", "size"]).to_dict("index")}
    for name, mk in models.items():
        oof = np.zeros(len(y))
        for s in np.unique(spk):
            te = spk == s
            m = mk().fit(X[~te], y[~te])
            oof[te] = m.predict_proba(X[te])[:, 1]
        sp = pd.DataFrame(dict(spk=spk, y=y, p=oof)).groupby("spk").agg(y=("y", "first"), p=("p", "mean"))
        summary[name] = dict(
            utt_auc=float(roc_auc_score(y, oof)),
            utt_bal_acc=float(balanced_accuracy_score(y, oof > 0.5)),
            speaker_acc=float(((sp.p > 0.5).astype(int) == sp.y).mean()),
            per_speaker_mean_prob={k: round(float(v), 3) for k, v in sp.p.items()},
        )
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2, default=str))
    print(json.dumps({k: v for k, v in summary.items() if k != "speakers"}, indent=2))


if __name__ == "__main__":
    main()
