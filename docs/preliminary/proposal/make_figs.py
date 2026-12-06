"""Generate the proposal figures as SVG (vector, Arial, 720 units wide so 13 px text prints at about 9 pt on a 6.27 in column).
Run: python3 docs/preliminary/proposal/make_figs.py
"""
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path(__file__).parent / "figs"
OUT.mkdir(exist_ok=True)
GREEN, GREEN_L = "#366452", "#e4efe9"
BLUE, BLUE_L = "#2f5d8a", "#e6eef7"
AMBER, AMBER_L = "#8a5a00", "#fbf0d9"
RED, RED_L = "#b3261e", "#fae4e2"
GREY, GREY_L, INK = "#555555", "#f2f2ee", "#1d1f1e"
FONT = "Arial, Helvetica, sans-serif"


class Svg:
    def __init__(self, w, h):
        self.w, self.h, self.parts = w, h, []
        self.parts.append(
            '<defs>'
            + "".join(
                f'<marker id="a{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>'
                for i, c in enumerate([INK, GREEN, BLUE, RED, AMBER, GREY])
            )
            + "</defs>"
        )

    def text(self, x, y, s, size=13, weight="normal", fill=INK, anchor="start", italic=False):
        st = ' font-style="italic"' if italic else ""
        self.parts.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{st}>{escape(s)}</text>')

    def box(self, x, y, w, h, title, lines=(), fill=GREEN_L, stroke=GREEN, tfill=None, rx=9, tsize=14.5, lsize=13, dash=False, lh=17.5, center=False):
        d = ' stroke-dasharray="6 4"' if dash else ""
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="1.6"{d}/>')
        ty = y + 21
        if not title and lines:  # title-less boxes: centre the lines vertically
            ty = y + (h - len(lines) * lh) / 2 + lh * 0.72 - lh
        cx = x + w / 2
        anc = "middle" if center else "start"
        tx = cx if center else x + 10
        if title:
            self.text(tx, ty, title, tsize, "bold", tfill or stroke, anc)
            ty += 4
        for ln in lines:
            ty += lh
            self.text(tx, ty, ln, lsize, "normal", INK, anc)

    def arrow(self, pts, color=INK, idx=0, dash=False, w=1.8):
        d = "M" + " L".join(f"{x} {y}" for x, y in pts)
        da = ' stroke-dasharray="5 4"' if dash else ""
        self.parts.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}"{da} marker-end="url(#a{idx})"/>')

    def line(self, x1, y1, x2, y2, color=GREY, w=1.2, dash=False):
        da = ' stroke-dasharray="4 4"' if dash else ""
        self.parts.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{w}"{da}/>')

    def diamond(self, cx, cy, hw, hh, title, fill=AMBER_L, stroke=AMBER):
        self.parts.append(f'<path d="M{cx} {cy-hh} L{cx+hw} {cy} L{cx} {cy+hh} L{cx-hw} {cy} Z" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>')
        self.text(cx, cy + 5, title, 14, "bold", stroke, "middle")

    def save(self, name):
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}">' + "".join(self.parts) + "</svg>"
        (OUT / name).write_text(svg)


# ---- Figure 1: the care loop ------------------------------------------------------------------------------------------
s = Svg(720, 330)
s.box(8, 14, 250, 232, "Stroke survivor at home", ["Phone, tablet or laptop", "Camera and microphone", "On-device AI sees and listens", "Voice and visual coaching", "Large text, Bahasa Indonesia", "Works offline"], tsize=15)
s.box(8, 262, 250, 54, "", ["Emergency: one tap, 119, offline"], fill=RED_L, stroke=RED, lsize=14, center=True, lh=22)
s.box(300, 98, 140, 132, "REGAIN server", ["Numbers only,", "with consent:", "sync, alerts,", "reports"], fill=BLUE_L, stroke=BLUE, tsize=15, center=True)
s.box(484, 14, 228, 140, "Therapist", ["Prescribes the programme", "Labels movements, so the", "AI learns this patient", "Triage and PDF reports"], tsize=15)
s.box(484, 186, 228, 130, "Family caregiver", ["Progress and calendar", "Alerts, weekly summary", "Joins with an invite code,", "access can be withdrawn"], tsize=15)
s.arrow([(258, 150), (300, 150)], GREEN, 1)
s.text(279, 138, "metrics", 12, "normal", GREEN, "middle")
s.arrow([(440, 130), (484, 90)], BLUE, 2)
s.arrow([(440, 200), (484, 240)], BLUE, 2)
s.arrow([(484, 44), (258, 44)], GREEN, 1)
s.text(371, 36, "programme and personal AI model", 12.5, "normal", GREEN, "middle")
s.text(371, 56, "(video and audio never leave the device)", 12, "normal", GREY, "middle", italic=True)
s.box(300, 252, 140, 64, "", ["prescribe, practise,", "measure, adapt"], fill=GREY_L, stroke=GREY, lsize=13, center=True, lh=20)
s.save("fig1_concept.svg")

# ---- Figure 2: the AI pipeline ----------------------------------------------------------------------------------------
s = Svg(720, 470)
s.parts.append(f'<rect x="1" y="1" width="718" height="146" rx="12" fill="none" stroke="{GREY}" stroke-width="1.3" stroke-dasharray="7 5"/>')
s.text(14, 20, "Runs on the device (browser Web Workers); video and audio never leave it", 12.5, "bold", GREY)
s.box(10, 30, 140, 108, "1 Sense", ["Camera, microphone", "Quality guard:", "light, framing, noise"], tsize=14.5)
s.box(182, 30, 170, 108, "2 Perceive", ["MediaPipe landmarks:", "pose, hand, face", "Object detection", "Whisper + acoustics"], tsize=14.5)
s.box(384, 30, 162, 108, "3 Measure", ["One Euro smoothing", "Per-person calibration", "Rep state machine", "ROM, smoothness"], tsize=14.5)
s.box(578, 30, 132, 108, "4 Judge", ["Personal model", "+ population", "prior"], fill=BLUE_L, stroke=BLUE, tsize=14.5)
for a, b in [(150, 182), (352, 384), (546, 578)]:
    s.arrow([(a, 84), (b, 84)], INK, 0)
s.diamond(644, 220, 58, 48, "Confident?")
s.arrow([(644, 138), (644, 172)], BLUE, 2)
s.box(330, 190, 214, 60, "Score and gentle cue", ["voice and visual feedback"], tsize=14, lh=18)
s.arrow([(586, 220), (544, 220)], GREEN, 1)
s.text(565, 212, "yes", 12, "bold", GREEN, "middle")
s.arrow([(644, 268), (644, 318)], AMBER, 4)
s.text(656, 296, "no", 12, "bold", AMBER)
s.box(576, 318, 134, 64, "Abstain", ["no score; flag", "for review"], fill=AMBER_L, stroke=AMBER, tsize=14, lh=17)
s.box(334, 318, 200, 64, "Therapist labels it", ["Complete, Incomplete,", "Compensation"], fill=AMBER_L, stroke=AMBER, tsize=14, lh=17)
s.box(98, 318, 200, 64, "Retrain in browser", ["model v + 1 for this", "patient only"], fill=BLUE_L, stroke=BLUE, tsize=14, lh=17)
s.arrow([(576, 350), (534, 350)], AMBER, 4)
s.arrow([(334, 350), (298, 350)], AMBER, 4)
s.arrow([(198, 318), (198, 164), (600, 164), (600, 138)], BLUE, 2, dash=True)
s.text(400, 158, "new labels, new model", 12, "normal", BLUE, "middle", italic=True)
s.box(10, 404, 700, 56, "Rules, not AI (transparent and testable)", ["Angles and repetition counting (geometry) | dose and daily plan with a reason | alerts | red-flag stop and 119"], fill=GREY_L, stroke=GREY, tsize=13.5, lsize=12.5, lh=18)
s.save("fig2_ai_pipeline.svg")

# ---- Figure 3: the user journey ---------------------------------------------------------------------------------------
s = Svg(720, 292)
steps = [
    ("1", "Sign up", "consent never pre-ticked", "A1, A2"),
    ("2", "Onboarding", "side, goals, display", ""),
    ("3", "Today's plan", "dose and a reason", "A3"),
    ("4", "Safety check", "stops on a red flag", "A4"),
    ("5", "Guided exercise", "fullscreen camera, voice", "A5"),
    ("6", "Result", "pain faces, symptoms", "A6"),
    ("7", "Family, therapist", "alerts, progress, review", "B1, B2"),
]
bw, bh, gx = 156, 84, 22
pos = []
for i, (n, t, sub, ref) in enumerate(steps):
    row, col = (0, i) if i < 4 else (1, i - 4)
    x = 8 + col * (bw + gx)
    y = 12 + row * 118
    fill, stroke = (GREEN_L, GREEN) if i not in (3,) else (AMBER_L, AMBER)
    s.box(x, y, bw, bh, "", [], fill=fill, stroke=stroke)
    s.parts.append(f'<circle cx="{x+20}" cy="{y+22}" r="13" fill="{stroke}"/>')
    s.text(x + 20, y + 27, n, 14, "bold", "#ffffff", "middle")
    s.text(x + 40, y + 27, t, 14, "bold", stroke)
    s.text(x + 12, y + 52, sub, 12.5, "normal", INK)
    if ref:
        s.text(x + 12, y + 72, "Appendix " + ref, 11.5, "normal", GREY, italic=True)
    pos.append((x, y))
for i in range(6):
    (x1, y1), (x2, y2) = pos[i], pos[i + 1]
    if i == 3:
        s.arrow([(x1 + bw / 2, y1 + bh), (x1 + bw / 2, y1 + bh + 17), (x2 + bw / 2, y2 - 17), (x2 + bw / 2, y2)], INK, 0)
    else:
        s.arrow([(x1 + bw, y1 + bh / 2), (x2, y2 + bh / 2)], INK, 0)
s.box(8, 240, 704, 42, "", ["Always on screen: Emergency (119, BE-FAST card) | language switch | help"], fill=RED_L, stroke=RED, lsize=13.5, center=True, lh=24)
s.save("fig3_journey.svg")

# ---- Figure 4: the architecture ---------------------------------------------------------------------------------------
s = Svg(720, 486)
s.parts.append(f'<rect x="1" y="1" width="470" height="262" rx="12" fill="#fbfdfc" stroke="{GREEN}" stroke-width="1.6"/>')
s.text(12, 21, "Patient / family device: progressive web app, offline-first", 13, "bold", GREEN)
s.box(10, 30, 224, 62, "UI: React 19 + TypeScript", ["3 role views, ID/EN, design tokens"], tsize=13.5, lsize=12, lh=16)
s.box(244, 30, 218, 62, "Exercise engine (TypeScript)", ["signals, reps, metrics, plan"], tsize=13.5, lsize=12, lh=16)
s.box(10, 102, 140, 74, "Vision worker", ["MediaPipe Tasks", "Vision 1.3.0"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16)
s.box(160, 102, 152, 74, "Speech worker", ["Whisper-base (ONNX,", "WASM) + acoustics"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16)
s.box(322, 102, 140, 74, "Personal model", ["train and score in", "the browser"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16)
s.box(10, 186, 224, 66, "Service worker + IndexedDB", ["outbox: idempotent sync"], fill=GREY_L, stroke=GREY, tsize=13.5, lsize=12, lh=16)
s.box(244, 186, 218, 66, "Browser APIs", ["Web Audio, Web Speech", "(voice), Web Push"], fill=GREY_L, stroke=GREY, tsize=13.5, lsize=12, lh=16)
s.parts.append(f'<rect x="486" y="1" width="233" height="262" rx="12" fill="#fbfdfc" stroke="{GREEN}" stroke-width="1.6"/>')
s.text(498, 21, "Therapist / family device", 13, "bold", GREEN)
s.box(496, 30, 213, 62, "Same PWA, other views", ["dashboards, triage"], tsize=13.5, lsize=12, lh=16)
s.box(496, 102, 213, 74, "Therapist tools", ["programme editor, labelling,", "review queue, PDF/CSV"], tsize=13.5, lsize=12, lh=16)
s.box(496, 186, 213, 66, "Family tools", ["alerts, weekly summary,", "invite by code"], tsize=13.5, lsize=12, lh=16)
s.line(0, 282, 720, 282, RED, 1.6, dash=True)
s.text(360, 276, "HTTPS: only derived numbers cross this line, never video or audio", 12.5, "bold", RED, "middle")
s.box(10, 296, 700, 34, "", ["Caddy 2 reverse proxy: automatic TLS, HSTS, CSP, request limits"], fill=GREY_L, stroke=GREY, lsize=13, center=True, lh=22)
s.parts.append(f'<rect x="1" y="342" width="718" height="142" rx="12" fill="#fafcff" stroke="{BLUE}" stroke-width="1.6"/>')
s.text(12, 362, "Server: Docker containers on an Indonesian cloud region", 13, "bold", BLUE)
s.box(10, 372, 214, 100, "API: FastAPI (Python 3.12)", ["REST + OpenAPI, SQLAlchemy 2", "argon2id, role-based access", "audit log, consent events"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16.5)
s.box(234, 372, 160, 100, "Worker: ARQ", ["alerts, Web Push", "PDF reports,", "optional jobs"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16.5)
s.box(404, 372, 150, 100, "PostgreSQL 17", ["metrics, plans,", "consents, audit", "(no media)"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16.5)
s.box(564, 372, 146, 100, "Redis 7", ["job queue,", "rate limits"], fill=BLUE_L, stroke=BLUE, tsize=13.5, lsize=12, lh=16.5)
s.save("fig4_architecture.svg")

# ---- Figure 5: the roadmap --------------------------------------------------------------------------------------------
s = Svg(720, 334)
cols = ["Dec 26", "Q1 27", "Q2 27", "Q3 27", "Q4 27", "Q1 28", "Q2 28", "Q3 28", "Q4 28"]
lx, cw, top, rh = 214, 56, 8, 29
for i, c in enumerate(cols):
    s.parts.append(f'<rect x="{lx + i*cw}" y="{top}" width="{cw-2}" height="24" rx="4" fill="{GREEN}"/>')
    s.text(lx + i * cw + cw / 2 - 1, top + 16.5, c, 12, "bold", "#ffffff", "middle")
rows = [
    ("Feasibility prototype, benchmarks", 0, 1, GREEN, "done"),
    ("Hacking Day build (if selected)", 1, 1.35, AMBER, ""),
    ("User research, clinical validation", 1, 3, BLUE, ""),
    ("MVP hardening and release", 2, 3, BLUE, ""),
    ("Pilot with partner clinics", 3, 4, GREEN, ""),
    ("Incubation, partners, funding", 4, 6, AMBER, ""),
    ("AI upgrades: patient and Indonesian", 4, 9, BLUE, ""),
    ("Market entry: clinic subscriptions", 5, 7, GREEN, ""),
    ("Expansion: more clinics and regions", 7, 9, GREEN, ""),
]
for r, (name, a, b, col, tag) in enumerate(rows):
    y = top + 34 + r * rh
    if r % 2 == 0:
        s.parts.append(f'<rect x="0" y="{y-3}" width="720" height="{rh}" fill="{GREY_L}"/>')
    s.text(8, y + 15, name, 13, "normal", INK)
    s.parts.append(f'<rect x="{lx + a*cw}" y="{y}" width="{(b-a)*cw-2}" height="19" rx="5" fill="{col}"/>')
    if tag:
        s.text(lx + a * cw + 6, y + 14, tag, 11.5, "bold", "#ffffff")
s.text(8, 326, "Milestones: pilot readout end of Q3 2027; first paying clinics Q1 2028; balance training deferred to 2028 (fall risk).", 12, "normal", GREY)
s.save("fig5_roadmap.svg")
print("figures written to", OUT)
