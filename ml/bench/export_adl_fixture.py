"""Golden ADL sequence for packages/vision (M12, ADR-0016): the VR-AOT "Move Can" avatar clip (CC BY 4.0), as filmed (a
camera facing the avatar, like a webcam: its right arm is pose 16), the same frames as the ADL E2E fake camera, run
through the models the app uses: pose (full), hands, and the object detector chosen by BM-OBJ-1 (EfficientDet-Lite2 int8).

Output: packages/vision/test/fixtures/adl_move_can.json.gz with per-frame
  t_ms, pose (33 × [x, y, visibility]), hands (2 × 21 × [x, y]), handedness, objects ([name, score, x, y, w, h] normalised).

Run: cd ml && .venv/bin/python bench/export_adl_fixture.py
"""

from __future__ import annotations

import gzip
import json
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "ml/cache/vraot/allo/12MoveCanRight.mp4"
OUT = ROOT / "packages/vision/test/fixtures/adl_move_can.json.gz"
MODELS = ROOT / "ml/models"


def main() -> None:
    BaseOptions, vision = mp.tasks.BaseOptions, mp.tasks.vision
    pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODELS / "pose_landmarker_full.task")),
        running_mode=vision.RunningMode.VIDEO, num_poses=1))
    hands = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(MODELS / "hand_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO, num_hands=2))
    det = vision.ObjectDetector.create_from_options(vision.ObjectDetectorOptions(
        base_options=BaseOptions(model_asset_path=str(MODELS / "efficientdet_lite2_int8.tflite")),
        running_mode=vision.RunningMode.VIDEO, score_threshold=0.2, max_results=5))
    cap = cv2.VideoCapture(str(SRC))
    fps = cap.get(cv2.CAP_PROP_FPS) or 15.0
    frames = []
    i = 0
    while True:
        ok, bgr = cap.read()
        if not ok:
            break
        t = int(i * 1000 / fps)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        H, W = rgb.shape[:2]
        img = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
        pr, hr, orr = pose.detect_for_video(img, t), hands.detect_for_video(img, t), det.detect_for_video(img, t)
        p = [[round(lm.x, 4), round(lm.y, 4), round(lm.visibility, 3)] for lm in pr.pose_landmarks[0]] if pr.pose_landmarks else None
        hs: list = [None, None]
        hd: list = [None, None]
        for k, (hl, hh) in enumerate(zip(hr.hand_landmarks[:2], hr.handedness[:2])):
            hs[k] = [[round(lm.x, 4), round(lm.y, 4)] for lm in hl]
            hd[k] = hh[0].category_name
        objs = []
        for d in orr.detections:
            b = d.bounding_box
            c = d.categories[0]
            objs.append([c.category_name, round(c.score, 3), round(b.origin_x / W, 4), round(b.origin_y / H, 4),
                         round(b.width / W, 4), round(b.height / H, 4)])
        frames.append(dict(t=t, pose=p, hands=hs, handedness=hd, objects=objs))
        i += 1
    cap.release()
    OUT.write_bytes(gzip.compress(json.dumps(dict(source="VR-AOT 12MoveCanRight (CC BY 4.0)", fps=fps,
                                                  frames=frames)).encode(), mtime=0))
    found = sum(any(o[0] in ("cup", "bottle", "vase", "wine glass") for o in f["objects"]) for f in frames)
    print(f"{len(frames)} frames, container found in {found} ({found / len(frames):.0%}), {OUT.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
