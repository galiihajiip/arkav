"""Generate eye-catching visual diagrams for Tech Stack, SDGs, and Business Frameworks.
Run: python3 docs/preliminary/proposal/make_new_figs.py
"""
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path(__file__).parent / "figs"
OUT.mkdir(exist_ok=True)
FONT = "Arial, Helvetica, sans-serif"

GREEN, GREEN_L, GREEN_D = "#2d5a47", "#eaf3ee", "#1c3b2e"
BLUE, BLUE_L = "#24527a", "#eaf1f8"
SLATE, SLATE_L = "#334155", "#f1f5f9"
DARK, INK, MUTED = "#111827", "#1f2937", "#4b5563"


def svg_wrap(w, h, parts):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">' + "".join(parts) + "</svg>"


def txt(parts, x, y, s, size=12, weight="normal", fill=INK, anchor="start", italic=False):
    st = ' font-style="italic"' if italic else ""
    parts.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{st}>{escape(str(s))}</text>')


# ---- Figure 6: Visual Tech Stack -----------------------------------------------------------------
p = []
p.append(f'<rect x="0" y="0" width="720" height="270" rx="10" fill="#ffffff"/>')
cols = [
    ("1. Client & Offline PWA", GREEN, GREEN_L, [
        ("React 19 + TypeScript 5.9", "Accessible bilingual UI (ID/EN)"),
        ("Vite 7 + Workbox PWA", "Installable, 198 KB bundle"),
        ("IndexedDB Outbox", "Offline-first idempotent sync"),
        ("Web Workers + Speech API", "Non-blocking UI & voice cues"),
    ]),
    ("2. On-Device AI Engine", BLUE, BLUE_L, [
        ("MediaPipe Tasks Vision 1.3", "Pose (33), Hand (21), Face (478)"),
        ("EfficientDet-Lite2 (int8)", "Cup & spoon object tracking"),
        ("Whisper-base ONNX (WASM)", "In-browser speech recognition"),
        ("Praat-Checked Acoustics", "Pitch, loudness & personal model"),
    ]),
    ("3. Backend & Clinical Sync", SLATE, SLATE_L, [
        ("FastAPI (Python 3.12)", "Async REST + OpenAPI 3"),
        ("PostgreSQL 17 + SQLAlchemy 2", "Metrics, plans, consent logs"),
        ("Redis 7 + ARQ Worker", "Async jobs, alerts & Web Push"),
        ("ReportLab PDF Engine", "Automated therapist summaries"),
    ]),
    ("4. Security & Privacy", GREEN_D, "#eef2f0", [
        ("Zero Video/Audio Upload", "Media stays 100% on device"),
        ("Argon2id + RBAC Sessions", "Patient, family, therapist roles"),
        ("UU PDP Consent Centre", "Explicit, revocable, exportable"),
        ("Caddy 2 + Docker Compose", "Auto TLS, HSTS, CSP, no 3rd AI"),
    ]),
]
cw, gap = 169, 10
for i, (title, accent, bg, items) in enumerate(cols):
    x = 8 + i * (cw + gap)
    p.append(f'<rect x="{x}" y="6" width="{cw}" height="258" rx="8" fill="{bg}" stroke="{accent}" stroke-width="1.4"/>')
    p.append(f'<rect x="{x}" y="6" width="{cw}" height="30" rx="8" fill="{accent}"/>')
    p.append(f'<rect x="{x}" y="22" width="{cw}" height="14" fill="{accent}"/>')
    txt(p, x + cw / 2, 26, title, 11.5, "bold", "#ffffff", "middle")
    for j, (head, sub) in enumerate(items):
        y = 46 + j * 53
        p.append(f'<rect x="{x+7}" y="{y}" width="{cw-14}" height="46" rx="5" fill="#ffffff" stroke="{accent}" stroke-width="0.7"/>')
        txt(p, x + 13, y + 18, head, 10.5, "bold", accent)
        txt(p, x + 13, y + 35, sub, 9.5, "normal", MUTED)

(OUT / "fig6_techstack.svg").write_text(svg_wrap(720, 270, p))


# ---- Figure 7: Visual SDGs Impact ----------------------------------------------------------------
p = []
p.append(f'<rect x="0" y="0" width="720" height="218" rx="10" fill="#ffffff"/>')
sdgs = [
    ("3", "GOOD HEALTH\n& WELL-BEING", "#4C9F38", "#eef7ec", "Targets 3.4 & 3.8",
     "Essential Rehab & NCD Care",
     ["Brings daily guided motor & speech", "therapy home where clinics lack staff.", "One-tap BE-FAST & 119 escalation", "reduces recurrent stroke delay."],
     "KPI: Weekly sessions, adherence >=64%"),
    ("10", "REDUCED\nINEQUALITIES", "#DD1367", "#fdf0f6", "Target 10.2",
     "Elderly & Rural Inclusion",
     ["Large-text (>=18px), one-handed,", "bilingual (ID/EN) voice-guided UX.", "Runs on existing family smartphones", "without costly wearables or clinics."],
     "KPI: Unaided task success & SUS score"),
    ("9", "INDUSTRY, INNOVATION\n& INFRASTRUCTURE", "#FD6925", "#fff4ed", "Targets 9.5 & 9.c",
     "Frugal On-Device AI",
     ["Offline-first PWA with WebAssembly", "inference eliminates cloud video cost.", "Therapist-calibrated personal models", "adapt to each patient's impairment."],
     "KPI: Offline completion, low server cost"),
]
sw, sgap = 228, 10
for i, (num, sname, col, bg, targ, headline, lines, kpi) in enumerate(sdgs):
    x = 8 + i * (sw + sgap)
    p.append(f'<rect x="{x}" y="6" width="{sw}" height="206" rx="8" fill="{bg}" stroke="{col}" stroke-width="1.5"/>')
    # SDG badge box
    p.append(f'<rect x="{x+10}" y="14" width="44" height="44" rx="6" fill="{col}"/>')
    txt(p, x + 32, 34, "SDG", 9, "bold", "#ffffff", "middle")
    txt(p, x + 32, 51, num, 17, "bold", "#ffffff", "middle")
    # Title beside badge
    nlines = sname.split("\n")
    txt(p, x + 62, 28, nlines[0], 11, "bold", col)
    txt(p, x + 62, 42, nlines[1] if len(nlines) > 1 else "", 11, "bold", col)
    txt(p, x + 62, 56, targ, 9.5, "bold", MUTED)
    # Headline
    txt(p, x + 10, 78, headline, 11.5, "bold", DARK)
    p.append(f'<line x1="{x+10}" y1="84" x2="{x+sw-10}" y2="84" stroke="{col}" stroke-width="0.8"/>')
    for j, ln in enumerate(lines):
        txt(p, x + 10, 102 + j * 17, ln, 10, "normal", INK)
    # KPI pill at bottom
    p.append(f'<rect x="{x+10}" y="176" width="{sw-20}" height="24" rx="5" fill="{col}"/>')
    txt(p, x + sw / 2, 192, kpi, 9.5, "bold", "#ffffff", "middle")

(OUT / "fig7_sdgs.svg").write_text(svg_wrap(720, 218, p))


# ---- Figure 8: Business Frameworks (TAM/SAM/SOM + B2B2C Value Chain + SWOT) ----------------------
p = []
p.append(f'<rect x="0" y="0" width="720" height="310" rx="10" fill="#ffffff"/>')

# Left panel: TAM / SAM / SOM Concentric Funnel
p.append(f'<rect x="6" y="6" width="234" height="298" rx="8" fill="#f8faf9" stroke="{GREEN}" stroke-width="1.4"/>')
txt(p, 123, 25, "Market Sizing (TAM / SAM / SOM)", 12, "bold", GREEN, "middle")
# Concentric circles
p.append(f'<circle cx="123" cy="112" r="72" fill="#dcebe4" stroke="{GREEN}" stroke-width="1.4"/>')
p.append(f'<circle cx="123" cy="126" r="50" fill="#b7d7c8" stroke="{GREEN}" stroke-width="1.4"/>')
p.append(f'<circle cx="123" cy="140" r="28" fill="{GREEN}" stroke="{GREEN_D}" stroke-width="1.4"/>')
txt(p, 123, 56, "TAM: National Stroke", 9.5, "bold", GREEN_D, "middle")
txt(p, 123, 68, ">330k deaths/yr · Rp5T+ JKN", 8.5, "normal", DARK, "middle")
txt(p, 123, 94, "SAM: Rehab Gap", 9.5, "bold", GREEN_D, "middle")
txt(p, 123, 106, "446+ Hospitals · 26k PT deficit", 8.5, "normal", DARK, "middle")
txt(p, 123, 138, "SOM", 10, "bold", "#ffffff", "middle")
txt(p, 123, 150, "Y3 Target", 8.5, "normal", "#ffffff", "middle")
# Bottom summary box inside TAM panel
p.append(f'<rect x="14" y="194" width="218" height="100" rx="6" fill="#ffffff" stroke="{GREEN}" stroke-width="0.9"/>')
txt(p, 22, 211, "Beachhead -> Scale Strategy:", 10, "bold", GREEN)
for j, ln in enumerate([
    "1. Surabaya Beachhead: 2.94M pop,",
    "   60+ hospitals & 63 Puskesmas.",
    "2. Year 3 SOM: 12 partner clinics,",
    "   210 premium families, 176 inst.",
    "   patients (Rp405M/yr revenue)."
]):
    txt(p, 22, 228 + j * 14, ln, 9.2, "normal", INK)

# Top-right panel: B2B2C Dual-Sided Revenue Model
p.append(f'<rect x="250" y="6" width="464" height="142" rx="8" fill="#f8fafc" stroke="{BLUE}" stroke-width="1.4"/>')
txt(p, 482, 25, "B2B2C Dual-Sided Revenue & Adoption Flywheel", 12, "bold", BLUE, "middle")
rev_boxes = [
    ("Free Patient Tier", "Rp0 / month", ["Core home exercises,", "BE-FAST 119 safety net,", "zero-friction onboarding"]),
    ("Patient Premium", "Rp79k / mo", ["Extended family alerts,", "rich progress history,", "optional add-on modules"]),
    ("Clinic SaaS (B2B)", "Rp750k / mo", ["Therapist triage queue,", "personal AI labelling,", "automated PDF reports"]),
    ("Institutional + Setup", "Rp35k/pt + Rp3M", ["Hospital/insurer volume", "contracts + onboarding", "& staff training fee"]),
]
rw = 104
for i, (rt, rp, rlines) in enumerate(rev_boxes):
    rx = 259 + i * (rw + 10)
    p.append(f'<rect x="{rx}" y="36" width="{rw}" height="102" rx="6" fill="#ffffff" stroke="{BLUE}" stroke-width="1"/>')
    p.append(f'<rect x="{rx}" y="36" width="{rw}" height="24" rx="6" fill="{BLUE}"/>')
    p.append(f'<rect x="{rx}" y="50" width="{rw}" height="10" fill="{BLUE}"/>')
    txt(p, rx + rw / 2, 52, rt, 9.5, "bold", "#ffffff", "middle")
    txt(p, rx + rw / 2, 74, rp, 10, "bold", BLUE, "middle")
    for j, ln in enumerate(rlines):
        txt(p, rx + rw / 2, 91 + j * 14, ln, 8.5, "normal", INK, "middle")

# Bottom-right panel: SWOT Strategic Matrix
p.append(f'<rect x="250" y="156" width="464" height="148" rx="8" fill="#ffffff" stroke="{SLATE}" stroke-width="1.4"/>')
txt(p, 482, 174, "SWOT Strategic Positioning", 12, "bold", SLATE, "middle")
swot = [
    (258, 182, "Strengths (Internal)", GREEN, GREEN_L, [
        "On-device AI: zero video server cost & UU PDP safe",
        "All-in-one motor, speech & cognitive + BE-FAST",
    ]),
    (486, 182, "Weaknesses (Internal)", "#8a5a00", "#fbf0d9", [
        "Pending real-patient clinical pilot validation",
        "Low-end phone camera & lighting sensitivity",
    ]),
    (258, 242, "Opportunities (External)", BLUE, BLUE_L, [
        "26,000 physiotherapist deficit across Indonesia",
        "JKN & private hospital post-discharge follow-up",
    ]),
    (486, 242, "Threats (External)", "#991b1b", "#fef2f2", [
        "SaMD regulatory classification boundaries",
        "Elderly digital literacy & adherence drop-off",
    ]),
]
for sx, sy, stitle, scol, sbg, slines in swot:
    p.append(f'<rect x="{sx}" y="{sy}" width="220" height="54" rx="5" fill="{sbg}" stroke="{scol}" stroke-width="1"/>')
    txt(p, sx + 8, sy + 15, stitle, 9.5, "bold", scol)
    for j, ln in enumerate(slines):
        txt(p, sx + 8, sy + 30 + j * 13, "• " + ln, 8.5, "normal", INK)

(OUT / "fig8_business_frameworks.svg").write_text(svg_wrap(720, 310, p))
print("new visual figures written to", OUT)
