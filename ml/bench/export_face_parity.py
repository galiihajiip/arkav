"""Parity fixture for packages/vision/src/face.ts: 6 dataset photos (CC BY-SA 4.0) as numbers only (landmarks rounded
to 5 decimals, blendshapes) with the features computed by face_features.py on the rounded points.
Usage: ../.venv/bin/python export_face_parity.py"""
import json
from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision
from PIL import Image

from face_features import features

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "references/repos/Facial-Stroke-Recognition-main/backend/ml_pipeline/dataset"
OUT = ROOT / "packages/vision/test/fixtures/face_parity.json"


def main():
    lm = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(ROOT / "ml/models/face_landmarker.task")), output_face_blendshapes=True))
    cases = []
    for folder in ("Stroke", "NonStroke"):
        for f in sorted((DATA / folder).glob("*.jpg"))[:3]:
            img = Image.open(f).convert("RGB")
            r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(img)))
            if not r.face_landmarks:
                continue
            pts = np.round(np.array([[p.x, p.y] for p in r.face_landmarks[0]]), 5)
            bl = {c.category_name: round(c.score, 6) for c in r.face_blendshapes[0]}
            aspect = img.size[0] / img.size[1]
            cases.append(dict(image=f"{folder}/{f.name}", aspect=aspect, points=pts.tolist(), blend=bl, expected=features(pts, aspect, bl)))
    OUT.write_text(json.dumps(dict(source="Kaggle Annotated Facial Images for Stroke Classification (CC BY-SA 4.0)", cases=cases)))
    print(f"wrote {len(cases)} cases -> {OUT} ({OUT.stat().st_size // 1024} KiB)")


if __name__ == "__main__":
    main()
