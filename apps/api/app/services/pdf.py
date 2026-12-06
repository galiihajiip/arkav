"""Bilingual PDF practice report (Block 14): a clinical-style layout over the report data (`reports.build`), with the
plan adjustments of the period, the model and exercise versions used, and a clear "not a diagnosis" statement.

Built with ReportLab's core fonts (Latin text only, no external font files); numbers are shown as recorded.
"""

from __future__ import annotations

import io
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

T = {
    "id": {
        "title": "Laporan Latihan REGAIN",
        "patient": "Pasien",
        "period": "Periode",
        "generated": "Dibuat",
        "summary": "Ringkasan",
        "sessions": "Sesi latihan",
        "active_days": "Hari berlatih",
        "planned_days": "Hari yang direncanakan",
        "adherence": "Kepatuhan",
        "total_reps": "Gerakan selesai",
        "per_exercise": "Per latihan",
        "exercise": "Latihan",
        "attempts": "Percobaan",
        "reps": "Gerakan lengkap",
        "partial": "Belum penuh",
        "mean_peak": "Puncak rata-rata",
        "symptoms": "Keluhan (dicatat pasien)",
        "mean_pain": "Rata-rata nyeri (0-10)",
        "mean_fatigue": "Rata-rata lelah (0-10)",
        "checks": "Jumlah catatan",
        "alerts": "Pemberitahuan",
        "none": "Tidak ada",
        "plan": "Penyesuaian latihan",
        "day": "Tanggal",
        "action": "Keputusan",
        "rule": "Aturan",
        "dose": "Dosis",
        "versions": "Versi model dan latihan",
        "disclaimer": (
            "Laporan ini berisi data latihan dari aplikasi REGAIN (kamera dan mikrofon perangkat rumah). Ini bukan "
            "diagnosis dan bukan pengganti pemeriksaan tenaga kesehatan. Angka dibandingkan dengan pasien sendiri dari "
            "waktu ke waktu, bukan dengan norma klinis."
        ),
    },
    "en": {
        "title": "REGAIN Practice Report",
        "patient": "Patient",
        "period": "Period",
        "generated": "Generated",
        "summary": "Summary",
        "sessions": "Practice sessions",
        "active_days": "Days practised",
        "planned_days": "Planned days",
        "adherence": "Adherence",
        "total_reps": "Movements completed",
        "per_exercise": "Per exercise",
        "exercise": "Exercise",
        "attempts": "Attempts",
        "reps": "Complete",
        "partial": "Partial",
        "mean_peak": "Mean peak",
        "symptoms": "Symptoms (patient-reported)",
        "mean_pain": "Mean pain (0-10)",
        "mean_fatigue": "Mean tiredness (0-10)",
        "checks": "Entries",
        "alerts": "Notices",
        "none": "None",
        "plan": "Practice adjustments",
        "day": "Date",
        "action": "Decision",
        "rule": "Rule",
        "dose": "Dose",
        "versions": "Model and exercise versions",
        "disclaimer": (
            "This report contains practice data from the REGAIN app (home device camera and microphone). It is not a "
            "diagnosis and does not replace an examination by a health professional. Numbers compare the patient with "
            "themself over time, not with clinical norms."
        ),
    },
}


def _fmt(v: Any) -> str:
    if v is None:
        return "-"
    if isinstance(v, float):
        return f"{v:.2f}".rstrip("0").rstrip(".")
    return str(v)


_LOGO = Path(__file__).resolve().parent.parent / "assets" / "regain-wordmark.png"


def _logo() -> Image | None:
    """The REGAIN wordmark (brand/, 1000x208 PNG, the logo's own green), 38 mm wide; the report works without it."""
    try:
        w = 38 * mm
        img = Image(str(_LOGO), width=w, height=w * 208 / 1000)
        img.hAlign = "LEFT"
        return img
    except Exception:
        return None


def build_pdf(
    data: dict[str, Any], *, patient_name: str, lang: str, plan: list[dict], versions: list[str]
) -> bytes:
    t = T[lang if lang in T else "id"]
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=t["title"],
        author="REGAIN",
    )
    ss = getSampleStyleSheet()
    h1, h2, body = (
        ss["Title"],
        ss["Heading2"],
        ParagraphStyle("b", parent=ss["BodyText"], fontSize=10, leading=13),
    )
    small = ParagraphStyle("s", parent=body, fontSize=8.5, leading=11, textColor=colors.HexColor("#444444"))

    def table(rows: list[list[Any]], widths: list[float] | None = None) -> Table:
        tb = Table(
            [[_fmt(c) if not isinstance(c, Paragraph) else c for c in r] for r in rows],
            colWidths=widths,
            hAlign="LEFT",
            repeatRows=1,
        )
        tb.setStyle(
            TableStyle(
                [
                    ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 9),
                    ("FONT", (0, 1), (-1, -1), "Helvetica", 9),
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EEF2")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )
        return tb

    p = data["period"]
    s = data["symptoms"]
    logo = _logo()
    story: list[Any] = [
        *([logo, Spacer(1, 4 * mm)] if logo else []),
        Paragraph(t["title"], h1),
        table(
            [
                [t["patient"], patient_name],
                [t["period"], f"{p['start']} - {p['end']} ({p['days']})"],
                [t["generated"], datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")],
            ],
            [45 * mm, 120 * mm],
        ),
        Spacer(1, 4 * mm),
        Paragraph(t["summary"], h2),
        table(
            [
                [t["sessions"], data["sessions"]],
                [t["active_days"], len(data["active_days"])],
                [t["planned_days"], data["planned_days"]],
                [
                    t["adherence"],
                    f"{round(100 * data['adherence'])}%" if data.get("adherence") is not None else None,
                ],
                [t["total_reps"], data["total_reps"]],
            ],
            [60 * mm, 40 * mm],
        ),
        Paragraph(t["per_exercise"], h2),
    ]
    ex = data.get("exercises") or {}
    story.append(
        table(
            [[t["exercise"], t["attempts"], t["reps"], t["partial"], t["mean_peak"]]]
            + [
                [slug, e.get("attempts"), e.get("reps"), e.get("partial"), e.get("mean_peak")]
                for slug, e in sorted(ex.items())
            ]
        )
        if ex
        else Paragraph(t["none"], body)
    )
    story += [
        Paragraph(t["symptoms"], h2),
        table(
            [
                [t["mean_pain"], s.get("mean_pain")],
                [t["mean_fatigue"], s.get("mean_fatigue")],
                [t["checks"], s.get("checks")],
            ],
            [60 * mm, 40 * mm],
        ),
    ]
    al = data.get("alerts") or {}
    story += [
        Paragraph(t["alerts"], h2),
        table([[k, v] for k, v in sorted(al.items())], [60 * mm, 40 * mm])
        if al
        else Paragraph(t["none"], body),
    ]
    story.append(Paragraph(t["plan"], h2))
    story.append(
        table(
            [[t["day"], t["exercise"], t["action"], t["rule"], t["dose"]]]
            + [
                [
                    r["day"],
                    r["exercise_slug"],
                    r["action"],
                    r["rule"],
                    f"{r['dose'].get('sets')} x {r['dose'].get('reps')} L{r['dose'].get('level')}",
                ]
                for r in plan
            ]
        )
        if plan
        else Paragraph(t["none"], body)
    )
    story += [
        Paragraph(t["versions"], h2),
        Paragraph(", ".join(versions) or "-", small),
        Spacer(1, 6 * mm),
        Paragraph(t["disclaimer"], small),
    ]
    doc.build(story)
    return buf.getvalue()
