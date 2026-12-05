"""BM-OBJ-1: household-object detection for the ADL tasks (M12, ADR-0016).

Candidates are the MediaPipe Object Detector models (COCO classes, run in the browser by the same tasks-vision runtime the
app already ships). Three test sets:

A. COCO val2017 images that contain a cup, spoon, bowl or bottle (held out from the models' COCO train split): AP@0.5 per
   class, all-point interpolation, over those images only.
B. The upper-limb exercise videos, "Lifting an object" (real webcams, a bottle held and partly hidden by the hand):
   share of sampled frames where a bottle/cup is found.
C. VR-AOT avatar videos with table objects (can, glass, bottle, spoon): share of sampled frames with a detection.

Also CPU latency per image. Run: cd ml && .venv/bin/python bench/bm_obj1.py
Outputs docs/benchmark/results/bm_obj1/summary.json.
"""

from __future__ import annotations

import glob
import os
import json
import random
import statistics
import time
import urllib.request
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "ml" / "cache"
OUT = ROOT / "docs" / "benchmark" / "results" / "bm_obj1"
MODELS = {
    "efficientdet_lite0_int8": "efficientdet_lite0_int8.tflite",
    "efficientdet_lite0_float16": "efficientdet_lite0_float16.tflite",
    "efficientdet_lite2_int8": "efficientdet_lite2_int8.tflite",
    "efficientdet_lite2_float16": "efficientdet_lite2_float16.tflite",
    "ssd_mobilenet_v2_float32": "ssd_mobilenet_v2_float32.tflite",
}
CLASSES = {"cup": 47, "spoon": 50, "bowl": 51, "bottle": 44}
N_COCO = 160
SEED = 7


def detector(path: Path) -> vision.ObjectDetector:
    opts = vision.ObjectDetectorOptions(
        base_options=mpt.BaseOptions(model_asset_path=str(path)), score_threshold=0.1, max_results=25
    )
    return vision.ObjectDetector.create_from_options(opts)


def run(det: vision.ObjectDetector, rgb: np.ndarray) -> tuple[list[tuple[str, float, list[float]]], float]:
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
    t0 = time.perf_counter()
    r = det.detect(img)
    ms = (time.perf_counter() - t0) * 1000
    out = []
    for d in r.detections:
        c = d.categories[0]
        b = d.bounding_box
        out.append((c.category_name, c.score, [b.origin_x, b.origin_y, b.width, b.height]))
    return out, ms


def iou(a: list[float], b: list[float]) -> float:
    ax2, ay2, bx2, by2 = a[0] + a[2], a[1] + a[3], b[0] + b[2], b[1] + b[3]
    iw = max(0.0, min(ax2, bx2) - max(a[0], b[0]))
    ih = max(0.0, min(ay2, by2) - max(a[1], b[1]))
    inter = iw * ih
    u = a[2] * a[3] + b[2] * b[3] - inter
    return inter / u if u > 0 else 0.0


def ap(scored: list[tuple[float, bool]], n_gt: int) -> float:
    """All-point interpolated average precision."""
    if n_gt == 0:
        return float("nan")
    scored.sort(key=lambda x: -x[0])
    tp = fp = 0
    prec, rec = [], []
    for _, ok in scored:
        tp += ok
        fp += not ok
        prec.append(tp / (tp + fp))
        rec.append(tp / n_gt)
    for i in range(len(prec) - 2, -1, -1):
        prec[i] = max(prec[i], prec[i + 1])
    out, prev = 0.0, 0.0
    for p, r in zip(prec, rec):
        out += p * (r - prev)
        prev = r
    return out


def coco_images() -> tuple[list[dict], dict[int, list[dict]]]:
    ann = json.loads((CACHE / "coco" / "instances_val2017.json").read_text())
    want = set(CLASSES.values())
    by_img: dict[int, list[dict]] = {}
    for a in ann["annotations"]:
        if a["category_id"] in want:
            by_img.setdefault(a["image_id"], []).append(a)
    imgs = [i for i in ann["images"] if i["id"] in by_img]
    random.Random(SEED).shuffle(imgs)
    # Balance: make sure spoons (rarest, smallest) are represented.
    spoon = [i for i in imgs if any(a["category_id"] == 50 for a in by_img[i["id"]])][: N_COCO // 3]
    rest = [i for i in imgs if i not in spoon][: N_COCO - len(spoon)]
    chosen = spoon + rest
    d = CACHE / "coco" / "val2017"
    d.mkdir(parents=True, exist_ok=True)
    for i in chosen:
        f = d / i["file_name"]
        if not f.exists():
            urllib.request.urlretrieve(i["coco_url"], f)
    return chosen, by_img


def part_a(dets: dict[str, vision.ObjectDetector]) -> dict:
    imgs, by_img = coco_images()
    res: dict = {}
    for name, det in dets.items():
        scored: dict[str, list[tuple[float, bool]]] = {c: [] for c in CLASSES}
        n_gt = dict.fromkeys(CLASSES, 0)
        lat = []
        for i in imgs:
            bgr = cv2.imread(str(CACHE / "coco" / "val2017" / i["file_name"]))
            out, ms = run(det, cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
            lat.append(ms)
            for c, cid in CLASSES.items():
                gts = [a for a in by_img[i["id"]] if a["category_id"] == cid and not a.get("iscrowd")]
                n_gt[c] += len(gts)
                used = [False] * len(gts)
                for cname, s, box in sorted((o for o in out if o[0] == c), key=lambda o: -o[1]):
                    best, bj = 0.0, -1
                    for j, g in enumerate(gts):
                        v = iou(box, g["bbox"])
                        if v > best and not used[j]:
                            best, bj = v, j
                    if best >= 0.5:
                        used[bj] = True
                    scored[c].append((s, best >= 0.5))
        res[name] = {
            "ap50": {c: round(ap(scored[c], n_gt[c]), 3) for c in CLASSES},
            "n_gt": n_gt,
            "latency_ms_median": round(statistics.median(lat), 1),
        }
        print("A", name, res[name])
    res["n_images"] = len(imgs)
    return res


def sample_frames(path: str, k: int) -> list[np.ndarray]:
    cap = cv2.VideoCapture(path)
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    out = []
    for t in np.linspace(0.2, 0.8, k):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(t * max(1, n - 1)))
        ok, bgr = cap.read()
        if ok:
            out.append(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
    cap.release()
    return out


def part_video(dets: dict[str, vision.ObjectDetector], files: list[str], classes: set[str], k: int, thr: float) -> dict:
    frames = [f for p in files for f in sample_frames(p, k)]
    res = {"n_frames": len(frames), "classes": sorted(classes), "score_threshold": thr}
    for name, det in dets.items():
        hit = 0
        for rgb in frames:
            out, _ = run(det, rgb)
            hit += any(c in classes and s >= thr for c, s, _ in out)
        res[name] = round(hit / max(1, len(frames)), 3)
        print("V", name, res[name])
    return res


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    only = os.environ.get("BM_OBJ_MODELS")  # e.g. "efficientdet_lite2_int8" to add one model to an existing summary
    dets = {k: detector(ROOT / "ml" / "models" / f) for k, f in MODELS.items() if not only or k in only.split(",")}
    old = json.loads((OUT / "summary.json").read_text()) if only and (OUT / "summary.json").exists() else {}
    summary: dict = {"models": MODELS, "seed": SEED}
    summary["A_coco_val2017"] = part_a(dets)
    ul = sorted(glob.glob(str(ROOT / "references/datasets/upper-limb-exercise-videos/Exercise/1_Lifting an Object/*/*/*.mp4")))
    random.Random(SEED).shuffle(ul)
    summary["B_lifting_object_bottle"] = part_video(dets, ul[:40], {"bottle", "cup", "vase"}, 4, 0.3)
    va = [str(CACHE / "vraot" / "allo" / f"{g}.mp4") for g in
          ("12MoveCanRight", "12MoveCanLeft", "20FlipGlassRight", "11DragBottleRight", "17PourBottleRight")]
    summary["C_vraot_cup_bottle"] = part_video(dets, va, {"cup", "bottle", "vase", "wine glass"}, 12, 0.3)
    sp = [str(CACHE / "vraot" / "allo" / f"{g}.mp4") for g in ("24RoundSpoonRight", "24RoundSpoonLeft")]
    summary["C_vraot_spoon_bowl"] = part_video(dets, sp, {"spoon", "bowl", "cup"}, 12, 0.3)
    for part, v in old.items():  # merge a partial run into the previous results
        if isinstance(v, dict) and isinstance(summary.get(part), dict):
            summary[part] = {**v, **summary[part]}
    (OUT / "summary.json").write_text(json.dumps(summary, indent=1) + "\n")
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
