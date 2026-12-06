import json, sys, subprocess, pathlib
H = pathlib.Path(__file__).parent
sys.path.insert(0, str(H.parent / "finance")); import model
M = json.load(open(H.parent / "finance" / "model.json")); B = M["base"]
f1 = lambda v: f"{v/1e6:,.1f}"; f2 = lambda v: f"{v/1e6:,.2f}"
def neg(v): return f"({abs(v)/1e6:,.1f})" if v < 0 else f"{v/1e6:,.1f}"
V = dict(rev1=f"{B['rev']['1']/1e6:.0f}", rev2=f"{B['rev']['2']/1e6:.0f}", rev3=f"{B['rev']['3']/1e6:.0f}",
  opex1=f1(B['opex']['1']), opex2=f1(B['opex']['2']), opex3=f1(B['opex']['3']),
  net1=neg(B['net']['1']), net2=neg(B['net']['2']), net3=neg(B['net']['3']),
  npv=f1(B['npv']), irr=f"{B['irr']*100:.1f}", payback_y=f"{B['payback_years']:.2f}", payback_m=f"{B['payback_years']*12:.0f}",
  peak=f1(-B['peak_deficit']))
R = [
"Aroor, S., Singh, R., &amp; Goldstein, L. B. (2017). BE-FAST: Reducing the proportion of strokes missed using the FAST mnemonic. <i>Stroke, 48</i>(2), 479–481. https://doi.org/10.1161/STROKEAHA.116.015169",
"Bazarevsky, V., Grishchenko, I., Raveendran, K., Zhu, T., Zhang, F., &amp; Grundmann, M. (2020). BlazePose: On-device real-time body pose tracking. arXiv:2006.10204.",
"Boersma, P., &amp; Weenink, D. (2024). <i>Praat: Doing phonetics by computer</i> [Computer program]. https://www.praat.org",
"Cieza, A., Causey, K., Kamenov, K., et al. (2020). Global estimates of the need for rehabilitation based on the Global Burden of Disease study 2019. <i>The Lancet, 396</i>(10267), 2006–2017. https://doi.org/10.1016/S0140-6736(20)32340-0",
"Dolatabadi, E., Taati, B., &amp; Mihailidis, A. (2017). The Toronto Rehab Stroke Pose dataset to detect compensation during stroke rehabilitation therapy. <i>Proc. EAI Int. Conf. Pervasive Computing Technologies for Healthcare</i>.",
"Geifman, Y., &amp; El-Yaniv, R. (2017). Selective classification for deep neural networks. <i>Advances in Neural Information Processing Systems, 30</i>. arXiv:1705.08500.",
"Gelineau, A., Perrochon, A., Robin, L., Daviet, J.-C., &amp; Mandigout, S. (2022). Measured and perceived effects of upper limb home-based exergaming interventions on activity after stroke: A systematic review and meta-analysis. <i>International Journal of Environmental Research and Public Health, 19</i>(15), 9112. https://doi.org/10.3390/ijerph19159112",
"Hardianto, Y. (2026). National survey of stroke rehabilitation services in Indonesia. <i>Disability and Rehabilitation</i>. https://doi.org/10.1080/09638288.2026.2680627",
"Katadata Databoks. (2024). <i>Warning: These age groups are at high risk of stroke</i> [citing Survei Kesehatan Indonesia 2023]. https://databoks.katadata.co.id/en/utilities/statistics/66978c4d44bf8/warning-these-age-groups-are-at-high-risk-of-stroke",
"Kementerian Kesehatan RI. (2024, October 25). Cegah stroke dengan aktivitas fisik. <i>Sehat Negeriku</i>. https://sehatnegeriku.kemkes.go.id/baca/umum/20241025/4046682/cegah-stroke-dengan-aktivitas-fisik",
"Kementerian Kesehatan RI. (2026). Tekan kasus stroke, pemerintah gencarkan upaya pencegahan masif dari hulu ke hilir. https://kemkes.go.id/id/tekan-kasus-stroke-pemerintah-gencarkan-upaya-pencegahan-masif-dari-hulu-ke-hilir",
"Kim, Y., Kim, M., Kim, J., &amp; Song, T. J. (2024). Smartphone-based speech therapy for poststroke dysarthria: Pilot randomized controlled trial. <i>Journal of Medical Internet Research, 26</i>, e56417. https://doi.org/10.2196/56417",
"Laver, K. E., Adey-Wakeling, Z., Crotty, M., Lannin, N. A., George, S., &amp; Sherrington, C. (2020). Telerehabilitation services for stroke. <i>Cochrane Database of Systematic Reviews</i>, CD010255. https://doi.org/10.1002/14651858.CD010255.pub3",
"Lugaresi, C., Tang, J., Nash, H., et al. (2019). MediaPipe: A framework for building perception pipelines. arXiv:1906.08172.",
"Radford, A., Kim, J. W., Xu, T., Brockman, G., McLeavey, C., &amp; Sutskever, I. (2022). Robust speech recognition via large-scale weak supervision. arXiv:2212.04356.",
"Republic of Indonesia. (2022). <i>Law No. 27 of 2022 on Personal Data Protection</i>.",
"Rudzicz, F., Namasivayam, A. K., &amp; Wolff, T. (2012). The TORGO database of acoustic and articulatory speech from speakers with dysarthria. <i>Language Resources and Evaluation, 46</i>(4), 523–541.",
"Summaka, M., et al. (2022). Neuroanatomical regions associated with non-progressive dysarthria post-stroke: A systematic review. <i>BMC Neurology, 22</i>. https://doi.org/10.1186/s12883-022-02877-x",
"Tan, M., Pang, R., &amp; Le, Q. V. (2020). EfficientDet: Scalable and efficient object detection. <i>Proc. IEEE/CVF CVPR</i>, 10781–10790. arXiv:1911.09070.",
"Thieme, H., Morkisch, N., Mehrholz, J., et al. (2018). Mirror therapy for improving motor function after stroke. <i>Cochrane Database of Systematic Reviews</i>, CD008449. https://doi.org/10.1002/14651858.CD008449.pub3",
"Times Indonesia. (2026). Atasi kekurangan 26.000 fisioterapis, IFI dorong sinergi perguruan tinggi. https://timesindonesia.co.id/indonesia-positif/596157/atasi-kekurangan-26000-fisioterapis-ifi-dorong-sinergi-perguruan-tinggi-penuhi-kebutuhan-nasional",
"Turrisi, R., Braccia, A., Emanuele, M., et al. (2021). EasyCall corpus: A dysarthric speech dataset. arXiv:2104.02542.",
"Unger, et al. (2025). Using deep learning to detect upper limb compensation in individuals post-stroke using consumer-grade webcams: A feasibility study. <i>Frontiers in Medicine</i>. https://doi.org/10.3389/fmed.2025.1645369",
"United Nations. (2015). <i>Transforming our world: The 2030 Agenda for Sustainable Development</i> (A/RES/70/1).",
"Zhang, F., Bazarevsky, V., Vakunov, A., et al. (2020). MediaPipe Hands: On-device real-time hand tracking. arXiv:2006.10214.",
]
V["refs"] = "\n".join(f'<p>{r}</p>' for r in R)
body = (H / "body.html").read_text()
for k, v in V.items(): body = body.replace("{{" + k + "}}", v)
assert "{{" not in body, [s for s in body.split("{{")[1:]][:2]

# Appendix A
def ph(f, cap): return f'<div class="shot"><img src="shots/{f}.png">{cap}</div>'
def dk(f, cap): return f'<div class="shotd"><img src="shots/{f}.png">{cap}</div>'
A = f'''<div class="pb app"><h1>Appendix A. Wireframes and Prototype Screens</h1>
<p class="small fmt">Figures A1 and A2 are screenshots of the working REGAIN prototype (English, light theme, 390×844 phone and desktop), arranged as annotated wireframes. All data shown is synthetic.</p>
<div class="shots">
{ph("a1-welcome","<b>A1.1</b> Welcome: one primary action")}{ph("a2-consent","<b>A1.2</b> Consent, never pre-ticked")}{ph("a3-plan","<b>A1.3</b> Daily plan with reasons")}{ph("a4-safety","<b>A1.4</b> Symptom check before practice")}
{ph("a5-camera","<b>A1.5</b> Fullscreen camera, large Emergency")}{ph("a6-result","<b>A1.6</b> Result: plain-language summary")}{ph("a7-speech","<b>A1.7</b> Speech: say the phrase")}{ph("a8-mirror","<b>A1.8</b> Mirror and watch-imagine-do")}
{ph("a9-emergency","<b>A1.9</b> Emergency: call 119 or family")}{ph("a10-privacy","<b>A1.10</b> Privacy and data rights")}
</div>
<p class="small" style="text-align:center"><b>Figure A1.</b> Survivor screens (phone). Source: REGAIN prototype.</p>
<div class="shots">
{dk("b1-family","<b>A2.1</b> Family view")}{dk("b2-triage","<b>A2.2</b> Therapist triage, highest concern first")}{dk("b4-therapist-patient","<b>A2.3</b> Therapist patient page")}
</div>
<p class="small" style="text-align:center"><b>Figure A2.</b> Family and therapist screens (desktop). Source: REGAIN prototype.</p></div>'''

# Appendix B
def row(cells, cls=""): return f'<tr class="{cls}">' + "".join(f'<td class="n">{c}</td>' if i else f'<td>{c}</td>' for i, c in enumerate(cells)) + "</tr>"
U = model.UNITS; P = model.PRICE
rev = lambda y, k: U[y][k] * P[k] * (12 if k != "impl" else 1)
streams = [("Patient Premium", "premium", "per user / month"), ("Clinic SaaS", "clinic", "per clinic / month"), ("Institutional", "inst", "per patient / month"), ("Implementation and training", "impl", "per deployment, one-off")]
t1 = '<table><tr><th>Stream</th><th class="n">Price (Rp)</th><th>Unit</th><th class="n">Units Y1</th><th class="n">Y2</th><th class="n">Y3</th></tr>' + "".join(
  f'<tr><td>{n}</td><td class="n">{P[k]:,}</td><td>{u}</td><td class="n">{U[1][k]}</td><td class="n">{U[2][k]}</td><td class="n">{U[3][k]}</td></tr>' for n, k, u in streams) + "</table>"
t1b = '<table><tr><th>Revenue (Rp million)</th><th class="n">Year 1</th><th class="n">Year 2</th><th class="n">Year 3</th></tr>' + "".join(
  row([n] + [f1(rev(y, k)) for y in (1, 2, 3)]) for n, k, u in streams) + row(["Total revenue"] + [f1(B["rev"][str(y)]) for y in (1, 2, 3)], "tot") + "</table>"
cap = "".join(f'<tr><td>{n}</td><td class="n">{v/1e6:.1f}</td></tr>' for n, v in model.CAPEX)
t2 = f'<table><tr><th>CAPEX item</th><th class="n">Rp million</th></tr>{cap}<tr class="tot"><td>Total CAPEX</td><td class="n">{B["capex"]/1e6:.1f}</td></tr></table>'
half = (len(model.OPEX_M) + 1) // 2
def opx(items): return "".join(f'<tr><td>{n}</td><td class="n">{v/1000:,.0f}</td></tr>' for n, v in items)
t3 = f'<table><tr><th>OPEX item, year 1</th><th class="n">Rp thousand / month</th></tr>{opx(model.OPEX_M)}<tr class="tot"><td>Total per month (Rp{B["opex_m"]/1e6:.2f} million; year 1: Rp{B["opex"]["1"]/1e6:.2f} million)</td><td class="n">{B["opex_m"]/1000:,.0f}</td></tr></table>'
def stmt(): 
    r = [row(["Revenue"] + [f1(B["rev"][str(y)]) for y in (1, 2, 3)]),
         row(["Operating cost (+10% a year)"] + [neg(-B["opex"][str(y)]) for y in (1, 2, 3)]),
         row(["Operating profit"] + [neg(B["op"][str(y)]) for y in (1, 2, 3)]),
         row(["Depreciation (CAPEX / 5)"] + [neg(-B["dep"])] * 3),
         row(["Net profit"] + [neg(B["net"][str(y)]) for y in (1, 2, 3)], "tot"),
         row(["Cumulative cash (after CAPEX)"] + [neg(B["cum"][str(y)]) for y in (1, 2, 3)])]
    return '<table><tr><th>Rp million</th><th class="n">Year 1</th><th class="n">Year 2</th><th class="n">Year 3</th></tr>' + "".join(r) + "</table>"
def sens():
    rows = []
    for nme, k in (("Revenue −20%", "low"), ("Base case", "base"), ("Revenue +20%", "high")):
        x = M[k]; irr = x["irr"]; pb = x["payback_years"]
        rows.append(row([nme, f1(x["rev"]["3"]), neg(x["net"]["1"]), neg(x["net"]["3"]), neg(x["npv"]), (f"{irr*100:.1f}%" if irr is not None and irr > -0.5 else "negative"), (f"{pb:.2f} y" if pb else "> 3 y")], "tot" if k == "base" else ""))
    return '<table><tr><th>Scenario</th><th class="n">Revenue Y3</th><th class="n">Net Y1</th><th class="n">Net Y3</th><th class="n">NPV</th><th class="n">IRR</th><th class="n">Payback</th></tr>' + "".join(rows) + "</table>"
chg = '''<table><tr><th style="width:4%">#</th><th style="width:44%">Change to the original team sheet</th><th>Reason</th></tr>
<tr><td>1</td><td>Legal and compliance maintenance (Rp500 thousand a month) added to total OPEX</td><td>The original sum stopped one row early and omitted Rp6 million a year</td></tr>
<tr><td>2</td><td>"Gemini API" (Rp750 thousand a month) replaced by bandwidth and storage (Rp300 thousand)</td><td>The locked design uses no third-party AI API; models are delivered to the device as files</td></tr>
<tr><td>3</td><td>"Supabase" renamed managed PostgreSQL and Redis, same amount</td><td>Matches the locked stack (Table 8)</td></tr>
<tr><td>4</td><td>Revenue built from units × price</td><td>Reproduces the team's Rp150, 270 and 405 million exactly, and makes assumptions auditable</td></tr>
<tr><td>5</td><td>Net profit, NPV, IRR, payback and R/C recomputed</td><td>Follow from changes 1 and 2</td></tr></table>'''
rc = B["rc"]
def tc(n, t): return f'<div class="tcap">Table {n}. <span>{t}</span></div>'
# cumulative cash chart (inline SVG)
pts = [(0, -B["capex"]), (1, B["cum"]["1"]), (2, B["cum"]["2"]), (3, B["cum"]["3"])]
lo, hi = -150e6, 100e6; W, Hh = 520, 150
X = lambda i: 95 + i * (W - 140) / 3; Y = lambda v: 15 + (hi - v) / (hi - lo) * (Hh - 40)
poly = " ".join(f"{X(i):.0f},{Y(v):.0f}" for i, v in pts)
ticks = "".join(f'<line x1="50" x2="{W-30}" y1="{Y(t*1e6):.0f}" y2="{Y(t*1e6):.0f}" stroke="#ccc"/><text x="46" y="{Y(t*1e6)+4:.0f}" text-anchor="end" font-size="10">{t}</text>' for t in (-150, -100, -50, 0, 50, 100))
labs = "".join(f'<circle cx="{X(i):.0f}" cy="{Y(v):.0f}" r="3.5" fill="#366452"/><text x="{X(i):.0f}" y="{Y(v)-8:.0f}" text-anchor="middle" font-size="10">{v/1e6:.1f}</text><text x="{X(i):.0f}" y="{Hh-12}" text-anchor="middle" font-size="10">{"Start" if i == 0 else "Year %d" % i}</text>' for i, v in pts)
chart = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {Hh}" width="75%" style="display:block;margin:auto;font-family:Times New Roman">{ticks}<line x1="50" x2="{W-30}" y1="{Y(0):.0f}" y2="{Y(0):.0f}" stroke="#000"/><polyline points="{poly}" fill="none" stroke="#366452" stroke-width="2.5"/>{labs}</svg>'
Bk = f'''<div class="pb app"><h1>Appendix B. Financial Projection</h1>
<p class="small fmt">Prepared with the team's finance lead from the team's financial sheet. Amounts, prices and the 10% discount rate follow that sheet; the corrections are listed in Table B5. A recalculating Excel workbook accompanies this proposal.</p>
{tc("B1","Prices and average paying units (unit build-up).")}{t1}{tc("B2","Revenue build-up (Rp million).")}{t1b}
<div class="two"><div>{tc("B3","Capital expenditure.")}{t2}</div><div>{tc("B4","Monthly operating expenditure, year 1.")}{t3}</div></div>
{tc("B5","Income statement, base case.")}{stmt()}
<p class="small fmt">Net present value at 10%: Rp{f1(B["npv"])} million. IRR: {B["irr"]*100:.1f}%. Payback: {B["payback_years"]*12:.0f} months. Revenue to cost ratio over three years: {rc:.2f}.</p>
<figure>{chart}<figcaption><b>Figure B1.</b> Cumulative cash after CAPEX, base case (Rp million). Source: the authors.</figcaption></figure>
{tc("B6","Sensitivity of revenue (Rp million).")}{sens()}
{tc("B7","Corrections to the original team sheet.")}{chg}</div>'''
Bk = Bk.replace("Table B5. <span>Income", "Table B5. <span>Income").replace("listed in Table B5", "listed in Table B7")
logo = (H.parent.parent.parent / "apps/api/app/assets/regain-wordmark.png")
cover = f'''<div class="cover"><div class="band"></div><div class="inner">
<img class="logo" src="file://{logo}"><p class="meta"><b>Hackvidia 11.0 · Arkavidia 11.0</b><br>Theme: Human-Centered Engineering in the AI Era<br>Subthemes: AI for Health &amp; Wellbeing; AI for Inclusive Access</p>
<h1>REGAIN: Inclusive AI-Powered Personalized and Independent Stroke Rehabilitation Platform Using Computer Vision and Automatic Speech Recognition for Health Technology Transformation</h1>
<div class="box"><b>Team:</b> [Team name]<br><b>Members:</b> [Name 1] · [Name 2] · [Name 3] · [Name 4]<br><b>Institution:</b> [University]<br><b>Submission:</b> Preliminary Round · December 2026</div></div>
<div class="note">Temporary cover. The designed cover will replace this page.</div><div class="band2"></div></div>'''
html = f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>REGAIN Proposal</title><link rel="stylesheet" href="style.css"></head><body>{cover}{body}{A}{Bk}</body></html>'
(H / "proposal.html").write_text(html)
print("html ok")
