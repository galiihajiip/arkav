"""Trace the REGAIN wordmark (green on white JPEG) into SVG path data, one path per letter. Run: make brand-trace"""
import json, sys
import numpy as np
from PIL import Image
import potrace
from scipy import ndimage

SRC = sys.argv[1] if len(sys.argv) > 1 else "brand/source/wordmark-green-on-white.jpeg"
im = Image.open(SRC).convert("RGB")
a = np.asarray(im).astype(float)
# Ink = distance from the background (white), so the soft JPEG edges threshold cleanly at half way.
bg = np.median(a[:20, :20].reshape(-1, 3), axis=0)
ink_rgb = np.median(a[(np.abs(a - bg).sum(2) > 200)], axis=0)
d = np.linalg.norm(a - bg, axis=2) / np.linalg.norm(ink_rgb - bg)
# 4x upscale (bicubic) before the threshold: smoother outlines for the tracer.
big = Image.fromarray((np.clip(d, 0, 1) * 255).astype(np.uint8)).resize((im.width * 4, im.height * 4), Image.BICUBIC)
mask = np.asarray(big) > 128
lab, n = ndimage.label(mask)
sizes = ndimage.sum(mask, lab, range(1, n + 1))
keep = [i + 1 for i, s in enumerate(sizes) if s > 2000]
print("components", n, "kept", len(keep), "ink rgb", ink_rgb.round(), "bg", bg.round(), file=sys.stderr)
# Order the letters left to right.
boxes = []
for i in keep:
    ys, xs = np.where(lab == i)
    boxes.append((xs.min(), xs.max(), ys.min(), ys.max(), i))
boxes.sort()
def path_d(m, ox, oy, scale):
    bm = potrace.Bitmap(~m)  # potracer treats False as ink; our mask is True where the letter is
    pl = bm.trace(turdsize=20, turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY, alphamax=1.0, opticurve=True, opttolerance=0.4)
    out = []
    f = lambda p: f"{round((p.x - ox) * scale)} {round((p.y - oy) * scale)}"
    for c in pl:
        out.append("M" + f(c.start_point))
        for s in c.segments:
            if s.is_corner: out.append("L" + f(s.c) + "L" + f(s.end_point))
            else: out.append("C" + f(s.c1) + " " + f(s.c2) + " " + f(s.end_point))
        out.append("Z")
    return "".join(out)
x0 = min(b[0] for b in boxes); x1 = max(b[1] for b in boxes); y0 = min(b[2] for b in boxes); y1 = max(b[3] for b in boxes)
W, H = x1 - x0, y1 - y0
scale = 1000 / W  # viewBox width 1000
res = {"viewBox": [0, 0, 1000, round(float(H * scale))], "inkRgb": [int(v) for v in ink_rgb], "letters": []}
for (bx0, bx1, by0, by1, i) in boxes:
    m = (lab == i)
    res["letters"].append({"d": path_d(m, x0, y0, scale), "bbox": [round(float((bx0 - x0) * scale)), round(float((by0 - y0) * scale)), round(float((bx1 - bx0) * scale)), round(float((by1 - by0) * scale))]})
json.dump(res, open("brand/logo-paths.json", "w"), separators=(",", ":"))
print(json.dumps({k: v for k, v in res.items() if k != "letters"}), [l["bbox"] for l in res["letters"]], file=sys.stderr)
