"""Facial asymmetry features. Python twin of packages/vision/src/face.ts (parity fixture checks equality).

Input: MediaPipe Face Landmarker points (478, x/y normalised to the image; we use the first 468 mesh points) and the
52 blendshapes. Steps: (1) aspect-correct x by image width/height, (2) rotate so the line between the inner eye corners
is horizontal (mid-sagittal alignment), (3) scale by the inter-ocular distance (IOD, between eye centres).
Indices use the person's anatomy: "r" = subject's right (image left in an unmirrored photo).
"""
from __future__ import annotations

import numpy as np

R_EYE_OUT, R_EYE_IN, L_EYE_IN, L_EYE_OUT = 33, 133, 362, 263
R_UPPER, R_LOWER, L_UPPER, L_LOWER = 159, 145, 386, 374
R_BROW, L_BROW = 105, 334
R_MOUTH, L_MOUTH = 61, 291
R_ALA, L_ALA = 98, 327
NOSE_TIP, FOREHEAD, CHIN = 1, 10, 152

FEATURES = ["brow", "eye", "mouth_v", "mouth_h", "nasolabial", "bs_smile", "bs_blink", "bs_brow", "bs_frown", "bs_cheek"]
BS = dict(smile=("mouthSmileLeft", "mouthSmileRight"), blink=("eyeBlinkLeft", "eyeBlinkRight"),
          brow=("browDownLeft", "browDownRight"), frown=("mouthFrownLeft", "mouthFrownRight"),
          cheek=("cheekSquintLeft", "cheekSquintRight"))


def align(pts: np.ndarray, aspect: float) -> tuple[np.ndarray, float]:
    """pts: (N, 2) normalised. Returns aligned points in IOD units (origin at inner-eye midpoint) and yaw proxy."""
    p = pts[:, :2].astype(np.float64).copy()
    p[:, 0] *= aspect
    a, b = p[R_EYE_IN], p[L_EYE_IN]
    ang = np.arctan2(b[1] - a[1], b[0] - a[0])
    c, s = np.cos(-ang), np.sin(-ang)
    o = (a + b) / 2
    q = (p - o) @ np.array([[c, s], [-s, c]])
    re, le = (q[R_EYE_OUT] + q[R_EYE_IN]) / 2, (q[L_EYE_OUT] + q[L_EYE_IN]) / 2
    iod = float(np.hypot(*(le - re)))
    q /= max(iod, 1e-9)
    # Yaw proxy: nose tip offset from the eye midline, in IOD (0 = facing the camera).
    yaw = float(q[NOSE_TIP, 0] - (q[R_EYE_OUT, 0] + q[L_EYE_OUT, 0]) / 2)
    return q, yaw


def features(pts: np.ndarray, aspect: float, blend: dict[str, float] | None) -> dict[str, float]:
    q, yaw = align(pts, aspect)
    eye_y = (q[R_EYE_OUT, 1] + q[L_EYE_OUT, 1] + q[R_EYE_IN, 1] + q[L_EYE_IN, 1]) / 4
    mid_x = (q[R_EYE_IN, 0] + q[L_EYE_IN, 0]) / 2
    f = dict(
        brow=abs((q[R_BROW, 1] - eye_y) - (q[L_BROW, 1] - eye_y)),
        eye=abs((q[R_LOWER, 1] - q[R_UPPER, 1]) - (q[L_LOWER, 1] - q[L_UPPER, 1])),
        mouth_v=abs(q[R_MOUTH, 1] - q[L_MOUTH, 1]),
        mouth_h=abs(abs(mid_x - q[R_MOUTH, 0]) - abs(q[L_MOUTH, 0] - mid_x)),
        nasolabial=abs(np.hypot(*(q[R_MOUTH] - q[R_ALA])) - np.hypot(*(q[L_MOUTH] - q[L_ALA]))),
    )
    for k, (l, r) in BS.items():
        f[f"bs_{k}"] = abs(blend[l] - blend[r]) if blend else float("nan")
    f = {k: float(v) for k, v in f.items()}
    f["yaw"] = yaw
    return f
