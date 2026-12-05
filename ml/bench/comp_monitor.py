"""Python twin of packages/vision/src/compensation.ts (CompensationMonitor). Kept equivalent so the benchmark measures
exactly what the app shows (parity fixture: packages/vision/test/fixtures/comp_parity.json).

Inputs per frame: left/right shoulder and head (x, y) in 2D image coordinates, y down (head = midpoint of the ears in
MediaPipe Pose, the head joint in Kinect). Relative to the person's own resting
baseline (calibration), in baseline shoulder widths:
  lean      apparent shoulder width growing (a torso leaning toward a front camera looks wider). TRSP AUC 0.95.
  hiking    a shoulder rising toward the head (shrug), the larger of the two sides. TRSP AUC 0.74.
  rotation  apparent width shrinking. TRSP AUC 0.54: trunk rotation is a depth movement a front camera cannot see
            reliably, so the cue is OFF by default ("not measurable from this angle").
A cue fires when an indicator stays above its personal threshold (max(min_abs, k·σ of the baseline)) for dwell_ms.
"""
from __future__ import annotations

import numpy as np

KINDS = ("lean", "hiking", "rotation")
DEFAULTS = dict(k=3.0, min_abs=dict(lean=0.08, hiking=0.06, rotation=0.08), dwell_ms=400)


def _raw(sh_l, sh_r, head):
    """(apparent shoulder width, left shoulder→head vertical gap, right shoulder→head vertical gap)."""
    return (float(np.hypot(sh_r[0] - sh_l[0], sh_r[1] - sh_l[1])), float(sh_l[1] - head[1]), float(sh_r[1] - head[1]))


class Monitor:
    def __init__(self, k: float = DEFAULTS["k"], min_abs: dict | None = None, dwell_ms: float = DEFAULTS["dwell_ms"],
                 enabled: tuple[str, ...] = ("lean", "hiking")):
        self.k, self.dwell, self.enabled = k, dwell_ms, enabled
        self.min_abs = min_abs or DEFAULTS["min_abs"]
        self.samples: list[tuple[float, float]] = []
        self.base = None
        self.since = {k: None for k in KINDS}

    def add_baseline(self, sh_l, sh_r, head):
        if np.all(np.isfinite([*sh_l, *sh_r, *head])):
            self.samples.append(_raw(sh_l, sh_r, head))

    def finish_baseline(self) -> bool:
        if len(self.samples) < 5:
            return False
        a = np.array(self.samples)
        wm, gl, gr = (float(np.median(a[:, i])) for i in range(3))
        dev = dict(lean=a[:, 0] / wm - 1, hiking=np.maximum(gl - a[:, 1], gr - a[:, 2]) / wm, rotation=1 - a[:, 0] / wm)
        self.base = dict(width=wm, gap_l=gl, gap_r=gr, thr={k: max(self.min_abs[k], self.k * float(np.std(dev[k]))) for k in KINDS})
        return True

    def deviations(self, sh_l, sh_r, head):
        if self.base is None or not np.all(np.isfinite([*sh_l, *sh_r, *head])):
            return None
        w, gl, gr = _raw(sh_l, sh_r, head)
        b = self.base
        return dict(lean=w / b["width"] - 1, hiking=max(b["gap_l"] - gl, b["gap_r"] - gr) / b["width"],
                    rotation=1 - w / b["width"])

    def push(self, sh_l, sh_r, head, t_ms: float) -> dict:
        d = self.deviations(sh_l, sh_r, head)
        out = {}
        for k in KINDS:
            over = k in self.enabled and d is not None and d[k] > self.base["thr"][k]
            if over and self.since[k] is None:
                self.since[k] = t_ms
            if not over:
                self.since[k] = None
            out[k] = bool(over and t_ms - self.since[k] >= self.dwell)
        return out
