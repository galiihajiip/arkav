import sys; sys.path.insert(0, "docs/preliminary/finance")
from model import *
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
wb = Workbook(); ws = wb.active; ws.title = "Assumptions"
H = Font(bold=True, color="FFFFFF"); F = PatternFill("solid", fgColor="366452"); INP = Font(color="0000FF")
def head(w, r, vals):
    for i, v in enumerate(vals, 1):
        c = w.cell(r, i, v); c.font = H; c.fill = F
ws["A1"] = "REGAIN financial projection (adjusted). Blue = input, black = formula. Rp."; ws["A1"].font = Font(bold=True)
head(ws, 3, ["Price", "Rp", "Unit"])
names = [("Patient Premium", "premium", "per user / month"), ("Clinic SaaS", "clinic", "per clinic / month"), ("Institutional", "inst", "per patient / month"), ("Implementation and training", "impl", "per deployment (one-off)")]
for i, (n, k, u) in enumerate(names):
    ws.cell(4 + i, 1, n); c = ws.cell(4 + i, 2, PRICE[k]); c.font = INP; ws.cell(4 + i, 3, u)
head(ws, 9, ["Average paying units", "Year 1", "Year 2", "Year 3"])
for i, (n, k, u) in enumerate(names):
    ws.cell(10 + i, 1, n)
    for y in (1, 2, 3):
        c = ws.cell(10 + i, 1 + y, UNITS[y][k]); c.font = INP
ws["A15"] = "OPEX growth per year"; ws["B15"] = GROWTH; ws["A16"] = "Discount rate"; ws["B16"] = DISC; ws["A17"] = "Asset life (years)"; ws["B17"] = LIFE
for r in (15, 16, 17): ws.cell(r, 2).font = INP
ws["A18"] = "Revenue scenario factor (1 = base, 0.8 = -20 %, 1.2 = +20 %)"; ws["B18"] = 1.0; ws["B18"].font = INP
ws.column_dimensions["A"].width = 52
for c in "BCD": ws.column_dimensions[c].width = 16

cx = wb.create_sheet("CAPEX"); head(cx, 1, ["Item", "Rp"])
for i, (n, v) in enumerate(CAPEX, 2):
    cx.cell(i, 1, n); cx.cell(i, 2, v).font = INP
n = len(CAPEX) + 2; cx.cell(n, 1, "Total CAPEX").font = Font(bold=True); cx.cell(n, 2, f"=SUM(B2:B{n-1})")
cx.column_dimensions["A"].width = 46; cx.column_dimensions["B"].width = 16
CAPEX_TOTAL = f"CAPEX!B{n}"

ox = wb.create_sheet("OPEX"); head(ox, 1, ["Item (year 1)", "Rp / month", "Rp / year"])
for i, (nme, v) in enumerate(OPEX_M, 2):
    ox.cell(i, 1, nme); ox.cell(i, 2, v).font = INP; ox.cell(i, 3, f"=B{i}*12")
m = len(OPEX_M) + 2
ox.cell(m, 1, "Total OPEX year 1 (all rows included)").font = Font(bold=True); ox.cell(m, 2, f"=SUM(B2:B{m-1})"); ox.cell(m, 3, f"=SUM(C2:C{m-1})")
ox.column_dimensions["A"].width = 54; ox.column_dimensions["B"].width = 16; ox.column_dimensions["C"].width = 16
OPEX1 = f"OPEX!C{m}"

st = wb.create_sheet("Statements"); head(st, 1, ["Rp", "Year 0", "Year 1", "Year 2", "Year 3"])
rows = ["Premium revenue", "Clinic SaaS revenue", "Institutional revenue", "Implementation revenue", "Total revenue", "OPEX", "Operating profit",
        "Depreciation", "Net profit", "Cash flow from operations", "CAPEX", "Net cash flow", "Cumulative cash"]
for i, r in enumerate(rows, 2): st.cell(i, 1, r)
col = {1: "C", 2: "D", 3: "E"}; ac = {1: "B", 2: "C", 3: "D"}
for y in (1, 2, 3):
    c, a = col[y], ac[y]
    st[f"{c}2"] = f"=Assumptions!{a}10*Assumptions!$B$4*12*Assumptions!$B$18"
    st[f"{c}3"] = f"=Assumptions!{a}11*Assumptions!$B$5*12*Assumptions!$B$18"
    st[f"{c}4"] = f"=Assumptions!{a}12*Assumptions!$B$6*12*Assumptions!$B$18"
    st[f"{c}5"] = f"=Assumptions!{a}13*Assumptions!$B$7*Assumptions!$B$18"
    st[f"{c}6"] = f"=SUM({c}2:{c}5)"
    st[f"{c}7"] = f"={OPEX1}*(1+Assumptions!$B$15)^{y-1}"
    st[f"{c}8"] = f"={c}6-{c}7"
    st[f"{c}9"] = f"={CAPEX_TOTAL}/Assumptions!$B$17"
    st[f"{c}10"] = f"={c}8-{c}9"
    st[f"{c}11"] = f"={c}10+{c}9"
    st[f"{c}12"] = 0
    st[f"{c}13"] = f"={c}11-{c}12"
prev = {1: "B", 2: "C", 3: "D"}
st["B12"] = f"={CAPEX_TOTAL}"; st["B13"] = "=-B12"; st["B14"] = "=B13"
for y in (1, 2, 3):
    c = col[y]; st[f"{c}14"] = f"={prev[y]}14+{c}13"
st["A16"] = "NPV"; st["B16"] = "=B13+NPV(Assumptions!B16,C13:E13)"
st["A17"] = "IRR"; st["B17"] = '=IFERROR(IRR(B13:E13),"n/a")'
st["A18"] = "Payback (years)"; st["B18"] = '=IF(E14<0,"> 3 years",IF(D14>=0,2-(D14/D13)+0,2+(-D14/E13)))'
st["A19"] = "Revenue / cost ratio (3 years)"; st["B19"] = f"=SUM(C6:E6)/({CAPEX_TOTAL}+SUM(C7:E7))"
st.column_dimensions["A"].width = 34
for c in "BCDE": st.column_dimensions[c].width = 18
for row in st.iter_rows(min_row=2, max_row=19, min_col=2, max_col=5):
    for c in row: c.number_format = '#,##0;[Red]-#,##0'
st["B17"].number_format = "0.0%"; st["B18"].number_format = "0.00"; st["B19"].number_format = "0.00"

ch = wb.create_sheet("Changes")
head(ch, 1, ["#", "Change against FINPRO REGAIN.xlsx", "Reason"])
for i, (a, b) in enumerate([
 ("Legal and compliance maintenance (Rp500k/month) added to Total OPEX", "The original SUM(B17:B30) stopped one row early, so Rp6M/year was missing."),
 ("Gemini API line (Rp750k/month) replaced by bandwidth and storage (Rp300k/month)", "The proposal commits to no third-party AI API; models run on the device."),
 ("Supabase renamed Managed PostgreSQL + Redis (same Rp750k)", "Matches the locked architecture (PostgreSQL 17, Redis 7)."),
 ("Revenue built from units x price", "Reproduces Rp150M / 270M / 405M exactly, but makes the assumptions auditable."),
 ("Net profit, NPV, IRR, payback recomputed with formulas", "Follow from change 1-2: OPEX year 1 is Rp200.16M, payback about 30.4 months, NPV about Rp31.9M."),
], 1):
    ch.cell(i + 1, 1, i); ch.cell(i + 1, 2, a); ch.cell(i + 1, 3, b)
ch.column_dimensions["B"].width = 70; ch.column_dimensions["C"].width = 70
wb.save("docs/preliminary/finance/FINPRO_REGAIN_adjusted.xlsx")
