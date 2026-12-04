"""Extract MediaPipe pose + hand landmarks from the upper-limb exercise videos.

Outputs one .npz per clip under ml/cache/landmarks/<pose_variant>/ with:
  t_ms (T,), pose (T,33,4) [x,y,z,visibility] normalised image coords, pose_world (T,33,3) metres,
  hands (T,2,21,3) image coords (NaN when absent), hand_score (T,2), hand_label (T,2) 0=Left 1=Right -1=none,
  pose_ms (T,), hand_ms (T,) inference time per frame.
Missing detections are NaN. Frames are sub-sampled with --stride.

Usage: .venv/bin/python bench/extract_landmarks.py --pose full --stride 2 --workers 4 [--limit N]
"""
from __future__ import annotations

import argparse
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
VIDEOS = ROOT / "references/datasets/upper-limb-exercise-videos/Exercise"
MODELS = ROOT / "ml/models"
CACHE = ROOT / "ml/cache/landmarks"

BaseOptions = mp.tasks.BaseOptions
vision = mp.tasks.vision


def _make(pose_variant: str):
    pose = vision.PoseLandmarker.create_from_options(
        vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(MODELS / f"pose_landmarker_{pose_variant}.task")),
            running_mode=vision.RunningMode.VIDEO,
            num_poses=1,
        )
    )
    hands = vision.HandLandmarker.create_from_options(
        vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(MODELS / "hand_landmarker.task")),
            running_mode=vision.RunningMode.VIDEO,
            num_hands=2,
        )
    )
    return pose, hands


def process(video: Path, pose_variant: str, stride: int) -> tuple[str, int, float]:
    # Label comes from the folder (Complete/Incomplete): 10 files named 04_02_00_* sit in both folders, so the filename's
    # completeness code is unreliable and stems collide. Cache name = <stem>__C|I.
    lab = "C" if video.parent.parent.name == "Complete" else "I"
    out = CACHE / pose_variant / f"{video.stem}__{lab}.npz"
    if out.exists():
        return video.name, -1, 0.0
    pose_lm, hand_lm = _make(pose_variant)
    cap = cv2.VideoCapture(str(video))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    rows = {k: [] for k in ("t_ms", "pose", "pose_world", "hands", "hand_score", "hand_label", "pose_ms", "hand_ms")}
    i = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if i % stride:
            i += 1
            continue
        t_ms = int(i * 1000.0 / fps)
        img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        t0 = time.perf_counter()
        pr = pose_lm.detect_for_video(img, t_ms)
        t1 = time.perf_counter()
        hr = hand_lm.detect_for_video(img, t_ms)
        t2 = time.perf_counter()
        p = np.full((33, 4), np.nan, np.float32)
        pw = np.full((33, 3), np.nan, np.float32)
        if pr.pose_landmarks:
            p[:] = [[l.x, l.y, l.z, l.visibility] for l in pr.pose_landmarks[0]]
            pw[:] = [[l.x, l.y, l.z] for l in pr.pose_world_landmarks[0]]
        h = np.full((2, 21, 3), np.nan, np.float32)
        hs = np.full(2, np.nan, np.float32)
        hl = np.full(2, -1, np.int8)
        for k, lms in enumerate(hr.hand_landmarks[:2]):
            h[k] = [[l.x, l.y, l.z] for l in lms]
            cat = hr.handedness[k][0]
            hs[k] = cat.score
            hl[k] = 0 if cat.category_name == "Left" else 1
        for key, val in (("t_ms", t_ms), ("pose", p), ("pose_world", pw), ("hands", h), ("hand_score", hs),
                         ("hand_label", hl), ("pose_ms", (t1 - t0) * 1e3), ("hand_ms", (t2 - t1) * 1e3)):
            rows[key].append(val)
        i += 1
    cap.release()
    pose_lm.close()
    hand_lm.close()
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, fps=fps, stride=stride, **{k: np.asarray(v) for k, v in rows.items()})
    n = len(rows["t_ms"])
    return video.name, n, float(np.mean(rows["pose_ms"])) if n else float("nan")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pose", default="full", choices=["lite", "full", "heavy"])
    ap.add_argument("--stride", type=int, default=2)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--limit", type=int, default=0, help="process only N clips (stratified by sorted order)")
    a = ap.parse_args()
    vids = sorted(VIDEOS.rglob("*.mp4"))
    if a.limit:
        vids = vids[:: max(1, len(vids) // a.limit)][: a.limit]
    t0 = time.time()
    done = 0
    with ProcessPoolExecutor(a.workers) as ex:
        futs = [ex.submit(process, v, a.pose, a.stride) for v in vids]
        for f in as_completed(futs):
            name, n, ms = f.result()
            done += 1
            if done % 25 == 0 or done == len(vids):
                print(f"[{done}/{len(vids)}] {name} frames={n} pose_ms={ms:.1f} elapsed={time.time()-t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
