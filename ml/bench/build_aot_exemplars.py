"""Build the action-observation (M6) exemplar library.

Sources (each exemplar keeps its source label in the library):
  * VR-AOT (Sci Data 2026, doi:10.1038/s41597-026-07252-w; Zenodo 10.5281/zenodo.15879945, CC BY 4.0): avatar videos of
    33 upper-limb gestures chosen with physiotherapists, allocentric (front) view, a left- and a right-arm version each.
    Download the Videos/AllocentricView mp4s into ml/cache/vraot/allo/ (see docs/progress/BLOCK_12.md).
  * Upper-limb stroke exercise video dataset (references/datasets): landmarks only (numbers), from the landmark cache.
    Its videos stay local (licence not yet confirmed).
  * Team recordings: --team path.mp4 --team-id ID --team-side left|right --team-kind arm|hand (consented recordings of
    REGAIN team members or therapists).

For every VR-AOT video: MediaPipe Pose (full) + Hands in VIDEO mode → landmarks; the person's bounding box over the clip
→ a cropped 360p H.264 clip (apps/web/public/aot/<id>_<side>.mp4, CC BY 4.0, attributed in CREDITS.md) and landmarks in
the crop's coordinates. Landmarks of every VR-AOT gesture go to ml/cache/vraot/landmarks.json.gz (for BM-AOT-1); the
shipped subset goes to packages/vision/src/aotLibrary.ts.

Usage: .venv/bin/python bench/build_aot_exemplars.py [--team ...]
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
import subprocess
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
VRAOT = ROOT / "ml/cache/vraot/allo"
LM_CACHE = ROOT / "ml/cache/landmarks/full"
OUT_VIDEO = ROOT / "apps/web/public/aot"
OUT_TS = ROOT / "packages/vision/src/aotLibrary.ts"
OUT_ALL = ROOT / "ml/cache/vraot/landmarks.json.gz"
MODELS = ROOT / "ml/models"
POSE_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24]
FPS_OUT = 15

VRAOT_CREDIT = "VR-AOT dataset (Sci Data 2026; Zenodo 10.5281/zenodo.15879945), CC BY 4.0"
UL_CREDIT = "Upper-limb stroke exercise video dataset (landmarks only)"

# Shipped gestures: seated, frontal, doable without the real object (mimed), rated suitable by the paper's
# physiotherapists (the paper's low-suitability items Reaching Lateral, Handle and both Throw Ball are left out).
SHIP = {
    "8ReachingKneeTable": ("aot_reach_table", "Meraih ke meja", "Reach to the table"),
    "9ReachingHighTarget": ("aot_reach_high", "Meraih ke atas", "Reach up high"),
    "3HitBallElbowFlex": ("aot_elbow_flex", "Menekuk siku", "Bend the elbow"),
    "13BringSoap": ("aot_bring_soap", "Mengangkat sabun", "Lift the soap"),
    "17PourBottle": ("aot_pour", "Menuang dari botol", "Pour from a bottle"),
    "18CleanTable": ("aot_clean_table", "Mengelap meja", "Wipe the table"),
    "23Hammer": ("aot_hammer", "Memalu", "Hammering"),
    "33ToothBrush": ("aot_toothbrush", "Menggosok gigi", "Brushing teeth"),
}
# Upper-limb dataset exercises: hand-centred camera, so the hand features are used (BM-AOT-1).
UL = {
    4: ("aot_open_hand", "Membuka tangan", "Opening the hand"),
    3: ("aot_lift_wrist", "Mengangkat pergelangan", "Lifting the wrist"),
    2: ("aot_extend_elbow", "Meluruskan siku", "Extending the elbow"),
    1: ("aot_lift_object", "Mengangkat benda", "Lifting an object"),
}


def landmarks(video: Path):
    BaseOptions, vision = mp.tasks.BaseOptions, mp.tasks.vision
    pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODELS / "pose_landmarker_full.task")),
        running_mode=vision.RunningMode.VIDEO, num_poses=1))
    hands = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODELS / "hand_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO, num_hands=2))
    cap = cv2.VideoCapture(str(video))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    step = max(1, round(fps / FPS_OUT))
    W, H = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    P, Hd, Hl, T = [], [], [], []
    i = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if i % step == 0:
            t = int(i * 1000 / fps)
            img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            pr, hr = pose.detect_for_video(img, t), hands.detect_for_video(img, t)
            p = np.full((33, 3), np.nan)
            if pr.pose_landmarks:
                p = np.array([[lm.x, lm.y, lm.visibility] for lm in pr.pose_landmarks[0]])
            h = np.full((2, 21, 2), np.nan)
            lab = [-1, -1]
            for k, (hl, hh) in enumerate(zip(hr.hand_landmarks[:2], hr.handedness[:2])):
                h[k] = [[lm.x, lm.y] for lm in hl]
                lab[k] = 0 if hh[0].category_name == "Left" else 1
            P.append(p); Hd.append(h); Hl.append(lab); T.append(t)
        i += 1
    cap.release()
    return dict(t=np.array(T), pose=np.array(P), hands=np.array(Hd), label=np.array(Hl), W=W, H=H, fps=fps)


def crop_box(d, margin=0.35):
    """Person box over the whole clip (pose points with visibility ≥ 0.5), widened, 4:3, in pixels."""
    p = d["pose"]
    ok = p[:, :, 2] >= 0.5
    xs, ys = p[:, :, 0][ok], p[:, :, 1][ok]
    if xs.size == 0:
        return 0, 0, d["W"], d["H"]
    x0, x1, y0, y1 = np.percentile(xs, 1), np.percentile(xs, 99), np.percentile(ys, 1), np.percentile(ys, 99)
    cx, cy = (x0 + x1) / 2 * d["W"], (y0 + y1) / 2 * d["H"]
    h = max((y1 - y0) * d["H"], (x1 - x0) * d["W"] * 3 / 4) * (1 + 2 * margin)
    w = h * 4 / 3
    w, h = min(w, d["W"]), min(h, d["H"])
    x = int(np.clip(cx - w / 2, 0, d["W"] - w)); y = int(np.clip(cy - h * 0.45, 0, d["H"] - h))
    return x, y, int(w) // 2 * 2, int(h) // 2 * 2


def to_crop(d, box):
    x, y, w, h = box
    p = d["pose"].copy()
    p[:, :, 0] = (p[:, :, 0] * d["W"] - x) / w
    p[:, :, 1] = (p[:, :, 1] * d["H"] - y) / h
    hd = d["hands"].copy()
    hd[..., 0] = (hd[..., 0] * d["W"] - x) / w
    hd[..., 1] = (hd[..., 1] * d["H"] - y) / h
    return p, hd


def r3(a):
    return [None if not np.isfinite(v) else round(float(v), 3) for v in np.asarray(a).ravel()]


def entry(id_, title, side, kind, source, licence, t, pose, hands, label, video=None):
    """Arm exemplars keep pose only (hands are not used by the arm features), which keeps the library small."""
    keep_hands = kind == "hand"
    return dict(id=id_, title=title, side=side, kind=kind, source=source, licence=licence, video=video,
                fps=FPS_OUT, tMs=[int(v) for v in t - t[0]], pose=r3(pose[:, POSE_IDX]),
                hands=r3(hands) if keep_hands else [], handLabel=[int(v) for v in np.asarray(label).ravel()] if keep_hands else [])


def transcode(src: Path, box, out: Path):
    x, y, w, h = box
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-an",
                    "-vf", f"crop={w}:{h}:{x}:{y},scale=-2:360,fps=24", "-c:v", "libx264", "-profile:v", "baseline",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "30", str(out)], check=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--team", type=Path)
    ap.add_argument("--team-id")
    ap.add_argument("--team-title", nargs=2, metavar=("ID", "EN"))
    ap.add_argument("--team-side", choices=["left", "right"])
    ap.add_argument("--team-kind", choices=["arm", "hand"], default="arm")
    a = ap.parse_args()

    OUT_VIDEO.mkdir(parents=True, exist_ok=True)
    lib, allv = [], []
    LMC = ROOT / "ml/cache/vraot/lm"
    LMC.mkdir(parents=True, exist_ok=True)
    for v in sorted(VRAOT.glob("*.mp4")):
        m = re.match(r"(\d+)(.+?)(Left|Right)\.mp4$", v.name)
        if not m:
            continue
        key, side = m.group(1) + m.group(2), m.group(3).lower()
        cache = LMC / f"{v.stem}.npz"
        if cache.exists():
            z = np.load(cache)
            d = dict(t=z["t"], pose=z["pose"], hands=z["hands"], label=z["label"], W=int(z["W"]), H=int(z["H"]), fps=float(z["fps"]))
        else:
            d = landmarks(v)
            np.savez_compressed(cache, **d)
        box = crop_box(d)
        pose, hands = to_crop(d, box)
        det = float(np.mean(np.isfinite(d["pose"][:, 15, 0]) & (d["pose"][:, [15, 16], 2].max(axis=1) >= 0.5)))
        allv.append(dict(gesture=key, n=int(m.group(1)), side=side, det=round(det, 3), **{k: v for k, v in entry(
            key, None, side, "arm", VRAOT_CREDIT, "CC BY 4.0", d["t"], pose, hands, d["label"]).items() if k in ("tMs", "pose")}))
        print(f"{v.name}: {len(d['t'])} frames, arm visible {det:.0%}, crop {box}")
        if key in SHIP:
            id_, ti, te = SHIP[key]
            out = OUT_VIDEO / f"{id_}_{side}.mp4"
            if not out.exists():
                transcode(v, box, out)
            lib.append(entry(id_, {"id": ti, "en": te}, side, "arm", VRAOT_CREDIT, "CC BY 4.0", d["t"], pose, hands, d["label"],
                             video=f"/aot/{id_}_{side}.mp4"))

    # Upper-limb dataset: per exercise, the complete clip with the best hand detection (ties: median length).
    for ex, (id_, ti, te) in UL.items():
        best = None
        for fp in sorted(LM_CACHE.glob(f"[0-9][0-9]_{ex:02d}_*__C.npz")):
            d = np.load(fp)
            p = d["pose"]
            side = int(np.argmax([np.nanstd(p[:, (15, 16)[k], 1]) + np.nanstd(p[:, (15, 16)[k], 0]) for k in (0, 1)]))
            det = float(np.mean(np.isfinite(d["hands"][:, :, 0, 0]).any(axis=1)))
            score = det - abs(len(d["t_ms"]) - 120) / 1000
            if best is None or score > best[0]:
                best = (score, fp, d, side)
        if best is None:
            continue
        _, fp, d, side = best
        sel = np.arange(len(d["t_ms"]))  # the cache is already sub-sampled (stride 2)
        pose = d["pose"][sel][:, :, [0, 1, 3]]
        lib.append(entry(id_, {"id": ti, "en": te}, "left" if side == 0 else "right", "hand",
                         f"{UL_CREDIT}, clip {fp.stem.split('__')[0]}", "to be confirmed (numbers only)",
                         d["t_ms"][sel], pose, d["hands"][sel][..., :2], d["hand_label"][sel]))
        print(f"UL exercise {ex}: {fp.name}")

    if a.team:
        d = landmarks(a.team)
        box = crop_box(d)
        pose, hands = to_crop(d, box)
        transcode(a.team, box, OUT_VIDEO / f"{a.team_id}_{a.team_side}.mp4")
        lib.append(entry(a.team_id, {"id": a.team_title[0], "en": a.team_title[1]}, a.team_side, a.team_kind,
                         "REGAIN team recording (consented)", "REGAIN", d["t"], pose, hands, d["label"],
                         video=f"/aot/{a.team_id}_{a.team_side}.mp4"))

    OUT_ALL.write_bytes(gzip.compress(json.dumps(allv, separators=(",", ":")).encode()))
    body = json.dumps(lib, ensure_ascii=False, separators=(",", ":"))
    OUT_TS.write_text(
        "// Generated by ml/bench/build_aot_exemplars.py. Do not edit by hand.\n"
        "// Pose points (x, y, visibility) in the order of AOT_POSE_IDX; hands 2×21 (x, y) with MediaPipe handedness\n"
        "// (0 Left, 1 Right, -1 none). Coordinates are relative to the exemplar video's crop (or the source frame).\n"
        "import type { AotExemplarData } from \"./aotPlayer\";\n\n"
        f"export const AOT_LIBRARY: AotExemplarData[] = {body};\n")
    print(f"{len(lib)} exemplars -> {OUT_TS} ({OUT_TS.stat().st_size / 1e3:.0f} kB); all VR-AOT landmarks -> {OUT_ALL}")


if __name__ == "__main__":
    main()
