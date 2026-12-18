"""Build the complete REGAIN proposal as a formatted .docx matching the PDF.
Run: python3 docs/preliminary/proposal/build_docx.py
"""
import json, pathlib, re, sys
from html.parser import HTMLParser
import pymupdf
from docx import Document
from docx.shared import Inches, Pt, Mm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent.parent
PNG_DIR = HERE / "assets" / "svg_png"
PNG_DIR.mkdir(parents=True, exist_ok=True)

# 1. Convert all SVG figures to crisp 250-DPI PNGs for Word compatibility
for svg in sorted((HERE / "figs").glob("*.svg")):
    doc_svg = pymupdf.open(str(svg))
    pix = doc_svg[0].get_pixmap(dpi=250)
    pix.save(str(PNG_DIR / f"{svg.stem}.png"))

# Also convert inline cumulative cash SVG from build.py if needed
sys.path.insert(0, str(HERE.parent / "finance"))
import model
M = json.load(open(HERE.parent / "finance" / "model.json"))
B = M["base"]
f1 = lambda v: f"{v/1e6:,.1f}"
def neg(v): return f"({abs(v)/1e6:,.1f})" if v < 0 else f"{v/1e6:,.1f}"

pts = [(0, -B["capex"]), (1, B["cum"]["1"]), (2, B["cum"]["2"]), (3, B["cum"]["3"])]
lo, hi = -150e6, 100e6
W, Hh = 520, 150
X = lambda i: 95 + i * (W - 140) / 3
Y = lambda v: 15 + (hi - v) / (hi - lo) * (Hh - 40)
poly = " ".join(f"{X(i):.0f},{Y(v):.0f}" for i, v in pts)
ticks = "".join(f'<line x1="50" x2="{W-30}" y1="{Y(t*1e6):.0f}" y2="{Y(t*1e6):.0f}" stroke="#ccc"/><text x="46" y="{Y(t*1e6)+4:.0f}" text-anchor="end" font-size="10">{t}</text>' for t in (-150, -100, -50, 0, 50, 100))
labs = "".join(f'<circle cx="{X(i):.0f}" cy="{Y(v):.0f}" r="3.5" fill="#366452"/><text x="{X(i):.0f}" y="{Y(v)-8:.0f}" text-anchor="middle" font-size="10">{v/1e6:.1f}</text><text x="{X(i):.0f}" y="{Hh-12}" text-anchor="middle" font-size="10">{"Start" if i == 0 else "Year %d" % i}</text>' for i, v in pts)
cash_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {Hh}" width="{W}" height="{Hh}">{ticks}<line x1="50" x2="{W-30}" y1="{Y(0):.0f}" y2="{Y(0):.0f}" stroke="#000"/><polyline points="{poly}" fill="none" stroke="#366452" stroke-width="2.5"/>{labs}</svg>'
cash_svg_path = PNG_DIR / "fig_b3_cash.svg"
cash_svg_path.write_text(cash_svg)
doc_c = pymupdf.open(str(cash_svg_path))
doc_c[0].get_pixmap(dpi=250).save(str(PNG_DIR / "fig_b3_cash.png"))

# 2. Crop top header and bottom footer strips from header footer.jpeg for clean Word header/footer
from PIL import Image
hf = Image.open(ROOT / "header footer.jpeg")
hw, hh = hf.size
hdr_crop = PNG_DIR / "word_header.png"
ftr_crop = PNG_DIR / "word_footer.png"
hf.crop((0, 0, hw, int(hh * 0.088))).save(hdr_crop)
hf.crop((0, int(hh * 0.945), hw, hh)).save(ftr_crop)

# 3. Create Document
doc = Document()
normal = doc.styles["Normal"]
normal.font.name = "Times New Roman"
normal.font.size = Pt(12)
normal.paragraph_format.line_spacing = 1.5
normal.paragraph_format.space_after = Pt(4)

# Section 0: Cover Page (no margins)
sec0 = doc.sections[0]
sec0.page_width = Mm(210)
sec0.page_height = Mm(297)
sec0.top_margin = Mm(0)
sec0.bottom_margin = Mm(0)
sec0.left_margin = Mm(0)
sec0.right_margin = Mm(0)
p_cov = doc.add_paragraph()
p_cov.paragraph_format.space_after = Pt(0)
p_cov.paragraph_format.line_spacing = 1.0
p_cov.add_run().add_picture(str(ROOT / "cover.jpeg"), width=Mm(210), height=Mm(297))

# Section 1: Main Proposal + Appendices (A4, 1in margins, header/footer)
sec1 = doc.add_section()
sec1.page_width = Mm(210)
sec1.page_height = Mm(297)
sec1.top_margin = Inches(1.05)
sec1.bottom_margin = Inches(0.85)
sec1.left_margin = Inches(1.0)
sec1.right_margin = Inches(1.0)
sec1.header_distance = Mm(0)
sec1.footer_distance = Mm(0)
sec1.header.is_linked_to_previous = False
sec1.footer.is_linked_to_previous = False

hp = sec1.header.paragraphs[0]
hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
hp.paragraph_format.space_after = Pt(0)
hp.add_run().add_picture(str(hdr_crop), width=Mm(210))

fp = sec1.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
fp.paragraph_format.space_after = Pt(0)
fp.add_run().add_picture(str(ftr_crop), width=Mm(210))


def add_h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text.upper())
    r.bold = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(12)
    r.font.color.rgb = RGBColor(0x1C, 0x3B, 0x2E)


def add_h2(text):
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.bold = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(12)
    r.font.color.rgb = RGBColor(0x1F, 0x29, 0x37)


def add_body_p(text, indent=True):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.first_line_indent = Inches(0.32) if indent else Inches(0)
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(text)
    r.font.name = "Times New Roman"
    r.font.size = Pt(12)


def add_cap(bold_prefix, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(4)
    r1 = p.add_run(bold_prefix)
    r1.bold = True
    r1.font.name = "Times New Roman"
    r1.font.size = Pt(9.5)
    r2 = p.add_run(text)
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(9.5)


def add_fig(img_path, width_in, bold_prefix, cap_text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(str(img_path), width=Inches(width_in))
    add_cap(bold_prefix, cap_text)


def add_table(headers, rows, col_widths=None, right_cols=()):
    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.style = "Table Grid"
    for c_idx, h in enumerate(headers):
        cell = tbl.rows[0].cells[c_idx]
        cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="DFE9E3"/>'))
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT if c_idx in right_cols else WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.first_line_indent = Inches(0)
        p.paragraph_format.line_spacing = 1.1
        p.paragraph_format.space_after = Pt(1)
        r = p.add_run(h)
        r.bold = True
        r.font.name = "Times New Roman"
        r.font.size = Pt(9.5)
    for r_idx, row_vals in enumerate(rows):
        is_tot = isinstance(row_vals, tuple)
        vals = row_vals[0] if is_tot else row_vals
        for c_idx, val in enumerate(vals):
            cell = tbl.rows[r_idx + 1].cells[c_idx]
            if is_tot:
                cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="F2F2F2"/>'))
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.RIGHT if c_idx in right_cols else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.first_line_indent = Inches(0)
            p.paragraph_format.line_spacing = 1.1
            p.paragraph_format.space_after = Pt(1)
            r = p.add_run(str(val))
            r.bold = is_tot
            r.font.name = "Times New Roman"
            r.font.size = Pt(9.5)
    if col_widths:
        for row in tbl.rows:
            for idx, w in enumerate(col_widths):
                row.cells[idx].width = Inches(w)


def add_img_grid(items, cols, img_w_in):
    rows_n = (len(items) + cols - 1) // cols
    tbl = doc.add_table(rows=rows_n, cols=cols)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    for idx, (img_path, label) in enumerate(items):
        r, c = divmod(idx, cols)
        cell = tbl.rows[r].cells[c]
        tcPr = cell._tc.get_or_add_tcPr()
        tcPr.append(parse_xml(f'<w:tcBorders {nsdecls("w")}><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>'))
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Inches(0)
        p.paragraph_format.line_spacing = 1.1
        p.paragraph_format.space_after = Pt(2)
        p.add_run().add_picture(str(img_path), width=Inches(img_w_in))
        p2 = cell.add_paragraph()
        p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p2.paragraph_format.first_line_indent = Inches(0)
        p2.paragraph_format.line_spacing = 1.1
        p2.paragraph_format.space_after = Pt(4)
        run = p2.add_run(label)
        run.bold = True
        run.font.name = "Times New Roman"
        run.font.size = Pt(8.5)


# 4. Parse body.html cleanly into Word elements
V = dict(
    rev1=f"{B['rev']['1']/1e6:.0f}", rev2=f"{B['rev']['2']/1e6:.0f}", rev3=f"{B['rev']['3']/1e6:.0f}",
    opex1=f1(B['opex']['1']), opex2=f1(B['opex']['2']), opex3=f1(B['opex']['3']),
    net1=neg(B['net']['1']), net2=neg(B['net']['2']), net3=neg(B['net']['3']),
    npv=f1(B['npv']), irr=f"{B['irr']*100:.1f}",
    payback_y=f"{B['payback_years']:.2f}", payback_m=f"{B['payback_years']*12:.0f}",
    peak=f1(-B['peak_deficit']),
    qr_figma="QR_FIGMA", qr_mobile="QR_MOBILE", qr_desktop="QR_DESKTOP",
)
body_html = (HERE / "body.html").read_text()
for k, v in V.items():
    body_html = body_html.replace("{{" + k + "}}", v)

def strip_tags(s):
    return re.sub(r"<[^>]+>", "", s).replace("&amp;", "&").replace("&gt;", ">").replace("&lt;", "<").strip()

# Walk top-level blocks in body.html
tokens = re.split(r"(<h1>.*?</h1>|<h2>.*?</h2>|<p>.*?</p>|<figure>.*?</figure>|<div class=\"tcap\"[^>]*>.*?</div>|<table>.*?</table>|<div class=\"preview-row\">.*?</div>|<div class=\"qr-row\">.*?</div>)", body_html, flags=re.S)
for tok in tokens:
    tok = tok.strip()
    if not tok or tok.startswith('<div class="refs">'):
        continue
    if tok.startswith("<h1>"):
        add_h1(strip_tags(tok))
    elif tok.startswith("<h2>"):
        add_h2(strip_tags(tok))
    elif tok.startswith("<p>"):
        add_body_p(strip_tags(tok), indent=True)
    elif tok.startswith("<figure>"):
        m_src = re.search(r'src="([^"]+)"', tok)
        m_cap = re.search(r'<figcaption>(.*?)</figcaption>', tok, flags=re.S)
        if m_src and m_cap:
            src_rel = m_src.group(1)
            img_file = (HERE / src_rel) if src_rel.startswith("assets/") else (PNG_DIR / f"{pathlib.Path(src_rel).stem}.png")
            cap = strip_tags(m_cap.group(1))
            m_b = re.match(r"^(Figure\s+\d+\.)\s*(.*)$", cap)
            bp, rest = (m_b.group(1) + " ", m_b.group(2)) if m_b else ("", cap)
            add_fig(img_file, 5.2 if src_rel.startswith("assets/") else 5.6, bp, rest)
    elif tok.startswith('<div class="tcap"'):
        txt = strip_tags(tok)
        m_b = re.match(r"^((?:Table|Figure)\s+[A-Z0-9]+\.)\s*(.*)$", txt)
        if m_b:
            add_cap(m_b.group(1) + " ", m_b.group(2))
        else:
            add_cap("", txt)
    elif tok.startswith("<table>"):
        trs = re.findall(r"<tr>(.*?)</tr>", tok, flags=re.S)
        hdrs = [strip_tags(x) for x in re.findall(r"<th[^>]*>(.*?)</th>", trs[0], flags=re.S)]
        rws = []
        for tr in trs[1:]:
            rws.append([strip_tags(x) for x in re.findall(r"<td[^>]*>(.*?)</td>", tr, flags=re.S)])
        add_table(hdrs, rws)
    elif tok.startswith('<div class="preview-row">'):
        add_img_grid([
            (HERE / "assets/mob_ONBOARDING.jpg", "Mobile Onboarding & Consent"),
            (HERE / "assets/mob_LATIHAN_HARIAN.jpg", "Daily Guided Exercise & Camera"),
            (HERE / "assets/desk_A4_Web_Terapis.jpg", "Desktop Therapist Triage View"),
        ], 3, 1.55)
    elif tok.startswith('<div class="qr-row">'):
        add_img_grid([
            (ROOT / "link design figma.jpeg", "Figma Design & Wireframes"),
            (ROOT / "link prototyping mobile.jpeg", "Interactive Mobile Prototype"),
            (ROOT / "link prototyping desktop.jpeg", "Interactive Desktop Prototype"),
        ], 3, 1.15)

# References
from build import R
for ref in R:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.first_line_indent = Inches(-0.25)
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(strip_tags(ref))
    r.font.name = "Times New Roman"
    r.font.size = Pt(9.5)

# Appendix A
doc.add_page_break()
add_h1("Appendix A. UI/UX Designs, Lo-Fi Wireframes, and Interactive Prototypes")
add_body_p("This appendix presents the complete low-fidelity wireframes, high-fidelity mobile and desktop UI/UX designs, and interactive prototype access links prepared for the Preliminary Stage. Judges may scan any QR code below to inspect the live Figma workspace and clickable prototypes directly.", indent=False)
add_img_grid([
    (ROOT / "link design figma.jpeg", "Figma Design & Wireframes"),
    (ROOT / "link prototyping mobile.jpeg", "Interactive Mobile Prototype"),
    (ROOT / "link prototyping desktop.jpeg", "Interactive Desktop Prototype"),
], 3, 1.2)
add_cap("Figure A1. ", "Scannable QR codes for Figma design files, mobile prototype, and desktop prototype.")

add_h2("A.1 Low-Fidelity Wireframes (Mobile & Web Architecture)")
add_fig(HERE / "assets/mob_WIREFRAME_REGAIN.jpg", 6.1, "Figure A2. ", "Complete mobile low-fidelity wireframe map covering 167 screens across patient, caregiver, therapist, and emergency flows.")
add_fig(HERE / "assets/desk_WIREFRAME_WEB_REGAIN_292_layar.jpg", 5.8, "Figure A3. ", "Complete desktop web low-fidelity wireframe map covering 292 screens for therapist triage, labelling, and reporting.")

doc.add_page_break()
add_h2("A.2 High-Fidelity Mobile Application Designs")
add_img_grid([
    (HERE / "assets/mob_ONBOARDING.jpg", "A4.1 Onboarding & Consent"),
    (HERE / "assets/mob_LATIHAN_HARIAN.jpg", "A4.2 Daily Exercise & Camera"),
    (HERE / "assets/mob_KELUARGA.jpg", "A4.3 Family Caregiver View"),
    (HERE / "assets/mob_TERAPIS.jpg", "A4.4 Therapist Mobile View"),
    (HERE / "assets/mob_DARURAT.jpg", "A4.5 BE-FAST & 119 Emergency"),
    (HERE / "assets/mob_Offline.jpg", "A4.6 Offline & Outbox Sync"),
    (HERE / "assets/mob_Tanya_Pelatih.jpg", "A4.7 Ask Coach & Guidance"),
    (HERE / "assets/mob_Laporan_dan_ekspor.jpg", "A4.8 Reports & PDF Export"),
    (HERE / "assets/mob_Pengguna_Tamu.jpg", "A4.9 Guest Trial Mode"),
    (HERE / "assets/mob_LAST.jpg", "A4.10 Completion & Summary"),
], 4, 1.35)
add_cap("Figure A4. ", "High-fidelity mobile UI/UX screens for stroke survivors, family caregivers, and therapists.")

doc.add_page_break()
add_h2("A.3 High-Fidelity Desktop Web Application Designs")
add_img_grid([
    (HERE / "assets/desk_00_Landing_untuk_Present_[landingStart].jpg", "A5.1 Presentation Landing"),
    (HERE / "assets/desk_01_Landing_REGAIN_Desktop_1440_x_900.jpg", "A5.2 Desktop Landing (1440x900)"),
    (HERE / "assets/desk_A1_Web_Pasien_Baru.jpg", "A5.3 New Patient Onboarding"),
    (HERE / "assets/desk_A2_Web_Latihan_Harian.jpg", "A5.4 Daily Exercise Session"),
    (HERE / "assets/desk_A3_Web_Keluarga.jpg", "A5.5 Family Dashboard"),
    (HERE / "assets/desk_A4_Web_Terapis.jpg", "A5.6 Therapist Triage Queue"),
    (HERE / "assets/desk_A5_Web_Darurat.jpg", "A5.7 Emergency Escalation"),
    (HERE / "assets/desk_A6_Web_Offline_dan_Sinkronisasi.jpg", "A5.8 Offline & Sync Status"),
    (HERE / "assets/desk_A7_Web_Tanya_Pelatih.jpg", "A5.9 Ask Coach Interface"),
    (HERE / "assets/desk_A8_Web_Laporan_dan_Ekspor.jpg", "A5.10 Reports & Export"),
    (HERE / "assets/desk_A9_Web_Pengguna_Tamu.jpg", "A5.11 Guest Trial Mode"),
    (HERE / "assets/desk_A10_Web_Keselamatan_Sesi.jpg", "A5.12 Pre-Session Safety Check"),
], 3, 1.75)
add_cap("Figure A5. ", "High-fidelity desktop web UI/UX screens for clinic therapists, caregivers, and home laptop users.")

# Appendix B
doc.add_page_break()
add_h1("Appendix B. Business Frameworks and Complete Financial Projection")
add_body_p("This appendix documents REGAIN's complete business model canvas, go-to-market economics, and three-year financial statements. Our B2B2C strategy pairs free patient access at hospital discharge with recurring B2B clinic SaaS and institutional contracts.", indent=False)
add_fig(ROOT / "lean canvas.png", 6.1, "Figure B1. ", "REGAIN Lean Canvas outlining problem, customer segments, UVP, channels, cost structure, and revenue streams.")
add_fig(ROOT / "financial projection.jpeg", 3.5, "Figure B2. ", "Visual financial projection summary and QR access to the recalculating workbook.")

doc.add_page_break()
U, P = model.UNITS, model.PRICE
rev = lambda y, k: U[y][k] * P[k] * (12 if k != "impl" else 1)
streams = [
    ("Patient Premium", "premium", "per user / month"),
    ("Clinic SaaS", "clinic", "per clinic / month"),
    ("Institutional", "inst", "per patient / month"),
    ("Implementation and training", "impl", "per deployment, one-off"),
]
add_cap("Table B1. ", "Unit prices and projected average paying units (Year 1–Year 3).")
add_table(["Stream", "Price (Rp)", "Unit", "Units Y1", "Y2", "Y3"],
          [[n, f"{P[k]:,}", u, U[1][k], U[2][k], U[3][k]] for n, k, u in streams],
          right_cols=(1, 3, 4, 5))

add_cap("Table B2. ", "Revenue build-up by stream (Rp million).")
add_table(["Revenue (Rp million)", "Year 1", "Year 2", "Year 3"],
          [[n] + [f1(rev(y, k)) for y in (1, 2, 3)] for n, k, _ in streams] +
          [(["Total revenue"] + [f1(B["rev"][str(y)]) for y in (1, 2, 3)],)],
          right_cols=(1, 2, 3))

add_cap("Table B3. ", "Capital expenditure (CAPEX).")
add_table(["CAPEX item", "Rp million"],
          [[n, f"{v/1e6:.1f}"] for n, v in model.CAPEX] + [(["Total CAPEX", f"{B['capex']/1e6:.1f}"],)],
          right_cols=(1,))

add_cap("Table B4. ", "Monthly operating expenditure (OPEX), Year 1.")
add_table(["OPEX item, year 1", "Rp thousand / month"],
          [[n, f"{v/1000:,.0f}"] for n, v in model.OPEX_M] +
          [(["Total per month (Rp16.68M; Year 1: Rp200.16M)", f"{B['opex_m']/1000:,.0f}"],)],
          right_cols=(1,))

add_cap("Table B5. ", "Projected income statement and cumulative cash flow, base case.")
add_table(["Rp million", "Year 1", "Year 2", "Year 3"],
          [
              ["Revenue"] + [f1(B["rev"][str(y)]) for y in (1, 2, 3)],
              ["Operating cost (+10% a year)"] + [neg(-B["opex"][str(y)]) for y in (1, 2, 3)],
              ["Operating profit"] + [neg(B["op"][str(y)]) for y in (1, 2, 3)],
              ["Depreciation (CAPEX / 5)"] + [neg(-B["dep"])] * 3,
              (["Net profit"] + [neg(B["net"][str(y)]) for y in (1, 2, 3)],),
              ["Cumulative cash (after CAPEX)"] + [neg(B["cum"][str(y)]) for y in (1, 2, 3)],
          ],
          right_cols=(1, 2, 3))
add_body_p(f"Net present value at 10% discount rate: Rp{f1(B['npv'])} million | IRR: {B['irr']*100:.1f}% | Payback: {B['payback_years']*12:.0f} months | Revenue-to-cost ratio: {B['rc']:.2f}.", indent=False)
add_fig(PNG_DIR / "fig_b3_cash.png", 5.0, "Figure B3. ", "Cumulative cash flow after CAPEX, base case (Rp million).")

add_cap("Table B6. ", "Revenue sensitivity analysis (Rp million).")
sens_rows = []
for nme, k in (("Revenue −20%", "low"), ("Base case", "base"), ("Revenue +20%", "high")):
    x = M[k]
    irr = x["irr"]
    pb = x["payback_years"]
    row_v = [nme, f1(x["rev"]["3"]), neg(x["net"]["1"]), neg(x["net"]["3"]), neg(x["npv"]),
             (f"{irr*100:.1f}%" if irr is not None and irr > -0.5 else "negative"),
             (f"{pb:.2f} y" if pb else "> 3 y")]
    sens_rows.append((row_v,) if k == "base" else row_v)
add_table(["Scenario", "Revenue Y3", "Net Y1", "Net Y3", "NPV", "IRR", "Payback"], sens_rows, right_cols=(1, 2, 3, 4, 5, 6))

# Appendix C
doc.add_page_break()
add_h1("Appendix C. Technical Benchmarks, Accessibility, Risk Register, and Medical Consultation")
add_body_p("This appendix provides detailed benchmark evidence on public datasets, human-centred accessibility specifications, the full FMEA risk register, and clinical safety guidelines established with our medical faculty advisor.", indent=False)

add_cap("Table C1. ", "Benchmark results on public datasets using person-disjoint splits (M1 Pro CPU; 960x540 frames).")
add_table(["Evaluation Task", "Public Dataset", "Observed Benchmark Result", "Design Implication"], [
    ["Complete vs incomplete rep", "491 exercise clips, 10 volunteers", "Personal AUC 0.94–1.00; population 0.69–0.97; single threshold 0.54–0.77", "Per-patient calibration is core"],
    ["Stroke compensation", "TRSP (Dolatabadi et al., 2017)", "Personal AUC 0.67; population 0.57; deterministic rules 0.64", "Shown only as gentle cues"],
    ["Dysarthria screening", "TORGO, 11 speakers", "Generic detector AUC 0.68", "No diagnostic score shown"],
    ["Speech phrase scoring", "TORGO 261 utterances; synthetic ID", "Whisper-base WER 0.21 control, 0.66 dysarthric; closed-set 10/10 vs 4/10 free ASR", "Closed-set known-text scoring"],
    ["On-device inference speed", "Browser Web Workers (960x540)", "Pose 28 FPS (lite 62), hand 19 FPS, face 38 FPS; hand found 96–100%", "Real-time without server upload"],
])

add_cap("Table C2. ", "Human-centred accessibility and safety engineering specifications.")
add_table(["Requirement", "Implementation Detail", "Verification Scope"], [
    ["Visual readability", "20 px default body text (minimum 18 px), system font scaling, light/dark/high-contrast themes", "Contrast and axe-core checks across 21 screens"],
    ["Motor reachability", "Touch targets >=56 px, one-handed bottom controls, fullscreen camera, voice commands", "Responsive layout verified from 360 px mobile to desktop"],
    ["Bilingual access", "Indonesian and English auto-detected with one-tap toggle across 1,811 UI strings", "Automated translation key parity checks"],
    ["Resilience & privacy", "Plain-language camera/mic/network recovery, IndexedDB outbox, un-ticked consent, BE-FAST 119", "Failure-injection and end-to-end journey checks"],
])

add_cap("Table C3. ", "Extended FMEA risk register (RPN = Severity x Occurrence x Detectability).")
add_table(["Risk Event", "RPN", "Engineered Mitigation and Clinical Safeguard"], [
    ["Wrong movement feedback harms or discourages", "210", "Selective abstention when confidence is low; therapist review queue; non-diagnostic wording; planned pilot validation"],
    ["Low-end phone, lighting, or camera limits", "168", "Automatic lite-model fallback, pre-session framing guard, sample-camera mode, and spoken recovery instructions"],
    ["Privacy breach or invalid consent", "150", "Zero raw video/audio upload, derived numbers only, explicit consent centre, Argon2id, UU PDP compliance"],
    ["Regulatory misclassification (SaMD)", "144", "Wellness and exercise-companion claims only, reviewed with medical faculty advisor prior to clinical pilot"],
    ["Low long-term patient adherence", "120", "Family invite codes, weekly plain-language summaries, short daily plans targeting >=64% adherence (Kim et al., 2024)"],
], right_cols=(1,))

add_h2("C.1 Summary of Consultation with Medical Faculty Advisor")
add_body_p("During the design of REGAIN, we consulted our faculty advisor, a lecturer in the Medical Study Program (Program Studi Kedokteran) at our university, to align the platform with clinical stroke rehabilitation realities. Four concrete engineering rules emerged from this consultation. First, REGAIN must never present itself as a diagnostic or prognostic medical device and must state on every result screen that scores are exercise indicators prescribed by the user's therapist. Second, every session must begin with a mandatory symptom screening check, halting immediately if chest pain, sudden severe dizziness, or new neurological weakness appears. Third, the BE-FAST emergency tool must remain strictly one-way toward calling 119 or contacting family and must never reassure a symptomatic user that they are safe. Fourth, because stroke survivors exhibit highly heterogeneous motor compensations, generic AI thresholds are insufficient, validating our decision to pair therapist-labelled personal models with confidence-gated abstention.", indent=False)

out_docx = HERE / "In Another Life Ya STEI ITB_Proposal.docx"
doc.save(str(out_docx))
print("docx ok:", out_docx)
