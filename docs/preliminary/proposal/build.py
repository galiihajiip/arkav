import json, sys, pathlib
H = pathlib.Path(__file__).parent
ROOT = H.parent.parent.parent
sys.path.insert(0, str(H.parent / "finance"))
import model

M = json.load(open(H.parent / "finance" / "model.json"))
B = M["base"]
f1 = lambda v: f"{v/1e6:,.1f}"
def neg(v): return f"({abs(v)/1e6:,.1f})" if v < 0 else f"{v/1e6:,.1f}"

V = dict(
    rev1=f"{B['rev']['1']/1e6:.0f}",
    rev2=f"{B['rev']['2']/1e6:.0f}",
    rev3=f"{B['rev']['3']/1e6:.0f}",
    opex1=f1(B['opex']['1']),
    opex2=f1(B['opex']['2']),
    opex3=f1(B['opex']['3']),
    net1=neg(B['net']['1']),
    net2=neg(B['net']['2']),
    net3=neg(B['net']['3']),
    npv=f1(B['npv']),
    irr=f"{B['irr']*100:.1f}",
    payback_y=f"{B['payback_years']:.2f}",
    payback_m=f"{B['payback_years']*12:.0f}",
    peak=f1(-B['peak_deficit']),
    qr_figma=(ROOT / "link design figma.jpeg").as_uri(),
    qr_mobile=(ROOT / "link prototyping mobile.jpeg").as_uri(),
    qr_desktop=(ROOT / "link prototyping desktop.jpeg").as_uri(),
)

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
for k, v in V.items():
    body = body.replace("{{" + k + "}}", v)
assert "{{" not in body, [s for s in body.split("{{")[1:]][:2]

# Cover and page background
cover_path = (ROOT / "cover.jpeg").as_uri()
cover = f'<div class="cover"><img class="cover-img" src="{cover_path}"></div>'

# Appendix A: UI/UX, Wireframes, and Interactive Prototypes
def mob_card(fname, cap):
    return f'<div class="shot"><img src="assets/{fname}">{cap}</div>'
def desk_card(fname, cap):
    return f'<div class="shotd"><img src="assets/{fname}">{cap}</div>'

A = f'''<div class="pb app"><h1>Appendix A. UI/UX Designs, Lo-Fi Wireframes, and Interactive Prototypes</h1>
<p class="fmt">This appendix presents the complete low-fidelity wireframes, high-fidelity mobile and desktop UI/UX designs, and interactive prototype access links prepared for the Preliminary Stage. Judges may scan any QR code below to inspect the live Figma workspace and clickable prototypes directly.</p>
<div class="qr-row">
  <div class="qr-card"><img src="{(ROOT / "link design figma.jpeg").as_uri()}"><div>Figma Design &amp; Wireframes</div></div>
  <div class="qr-card"><img src="{(ROOT / "link prototyping mobile.jpeg").as_uri()}"><div>Interactive Mobile Prototype</div></div>
  <div class="qr-card"><img src="{(ROOT / "link prototyping desktop.jpeg").as_uri()}"><div>Interactive Desktop Prototype</div></div>
</div>
<div class="tcap">Figure A1. <span>Scannable QR codes for Figma design files, mobile prototype, and desktop prototype.</span></div>

<h2>A.1 Low-Fidelity Wireframes (Mobile &amp; Web Architecture)</h2>
<figure><img src="assets/mob_WIREFRAME_REGAIN.jpg" style="width:94%;border:0.7pt solid #444"><figcaption><b>Figure A2.</b> Complete mobile low-fidelity wireframe map covering 167 screens across patient, caregiver, therapist, and emergency flows.</figcaption></figure>
<figure><img src="assets/desk_WIREFRAME_WEB_REGAIN_292_layar.jpg" style="width:94%;border:0.7pt solid #444"><figcaption><b>Figure A3.</b> Complete desktop web low-fidelity wireframe map covering 292 screens for therapist triage, labelling, and reporting.</figcaption></figure>

<div class="pb"><h2>A.2 High-Fidelity Mobile Application Designs</h2>
<div class="shots">
  {mob_card("mob_ONBOARDING.jpg", "<b>A4.1</b> Onboarding &amp; Consent")}
  {mob_card("mob_LATIHAN_HARIAN.jpg", "<b>A4.2</b> Daily Exercise &amp; Camera")}
  {mob_card("mob_KELUARGA.jpg", "<b>A4.3</b> Family Caregiver View")}
  {mob_card("mob_TERAPIS.jpg", "<b>A4.4</b> Therapist Mobile View")}
  {mob_card("mob_DARURAT.jpg", "<b>A4.5</b> BE-FAST &amp; 119 Emergency")}
  {mob_card("mob_Offline.jpg", "<b>A4.6</b> Offline &amp; Outbox Sync")}
  {mob_card("mob_Tanya_Pelatih.jpg", "<b>A4.7</b> Ask Coach &amp; Guidance")}
  {mob_card("mob_Laporan_dan_ekspor.jpg", "<b>A4.8</b> Reports &amp; PDF Export")}
  {mob_card("mob_Pengguna_Tamu.jpg", "<b>A4.9</b> Guest Trial Mode")}
  {mob_card("mob_LAST.jpg", "<b>A4.10</b> Completion &amp; Summary")}
</div>
<div class="tcap">Figure A4. <span>High-fidelity mobile UI/UX screens for stroke survivors, family caregivers, and therapists.</span></div></div>

<div class="pb"><h2>A.3 High-Fidelity Desktop Web Application Designs</h2>
<div class="shots">
  {desk_card("desk_00_Landing_untuk_Present_[landingStart].jpg", "<b>A5.1</b> Presentation Landing")}
  {desk_card("desk_01_Landing_REGAIN_Desktop_1440_x_900.jpg", "<b>A5.2</b> Desktop Landing (1440x900)")}
  {desk_card("desk_A1_Web_Pasien_Baru.jpg", "<b>A5.3</b> New Patient Onboarding")}
  {desk_card("desk_A2_Web_Latihan_Harian.jpg", "<b>A5.4</b> Daily Exercise Session")}
  {desk_card("desk_A3_Web_Keluarga.jpg", "<b>A5.5</b> Family Dashboard")}
  {desk_card("desk_A4_Web_Terapis.jpg", "<b>A5.6</b> Therapist Triage Queue")}
  {desk_card("desk_A5_Web_Darurat.jpg", "<b>A5.7</b> Emergency Escalation")}
  {desk_card("desk_A6_Web_Offline_dan_Sinkronisasi.jpg", "<b>A5.8</b> Offline &amp; Sync Status")}
  {desk_card("desk_A7_Web_Tanya_Pelatih.jpg", "<b>A5.9</b> Ask Coach Interface")}
  {desk_card("desk_A8_Web_Laporan_dan_Ekspor.jpg", "<b>A5.10</b> Reports &amp; Export")}
  {desk_card("desk_A9_Web_Pengguna_Tamu.jpg", "<b>A5.11</b> Guest Trial Mode")}
  {desk_card("desk_A10_Web_Keselamatan_Sesi.jpg", "<b>A5.12</b> Pre-Session Safety Check")}
</div>
<div class="tcap">Figure A5. <span>High-fidelity desktop web UI/UX screens for clinic therapists, caregivers, and home laptop users.</span></div></div>
</div>'''

# Appendix B: Business Frameworks & Financial Projection
def row(cells, cls=""):
    return f'<tr class="{cls}">' + "".join(f'<td class="n">{c}</td>' if i else f'<td>{c}</td>' for i, c in enumerate(cells)) + "</tr>"

U = model.UNITS
P = model.PRICE
rev = lambda y, k: U[y][k] * P[k] * (12 if k != "impl" else 1)
streams = [
    ("Patient Premium", "premium", "per user / month"),
    ("Clinic SaaS", "clinic", "per clinic / month"),
    ("Institutional", "inst", "per patient / month"),
    ("Implementation and training", "impl", "per deployment, one-off"),
]
t1 = '<table><tr><th>Stream</th><th class="n">Price (Rp)</th><th>Unit</th><th class="n">Units Y1</th><th class="n">Y2</th><th class="n">Y3</th></tr>' + "".join(
    f'<tr><td>{n}</td><td class="n">{P[k]:,}</td><td>{u}</td><td class="n">{U[1][k]}</td><td class="n">{U[2][k]}</td><td class="n">{U[3][k]}</td></tr>'
    for n, k, u in streams
) + "</table>"
t1b = '<table><tr><th>Revenue (Rp million)</th><th class="n">Year 1</th><th class="n">Year 2</th><th class="n">Year 3</th></tr>' + "".join(
    row([n] + [f1(rev(y, k)) for y in (1, 2, 3)]) for n, k, u in streams
) + row(["Total revenue"] + [f1(B["rev"][str(y)]) for y in (1, 2, 3)], "tot") + "</table>"
cap = "".join(f'<tr><td>{n}</td><td class="n">{v/1e6:.1f}</td></tr>' for n, v in model.CAPEX)
t2 = f'<table><tr><th>CAPEX item</th><th class="n">Rp million</th></tr>{cap}<tr class="tot"><td>Total CAPEX</td><td class="n">{B["capex"]/1e6:.1f}</td></tr></table>'
def opx(items):
    return "".join(f'<tr><td>{n}</td><td class="n">{v/1000:,.0f}</td></tr>' for n, v in items)
t3 = f'<table><tr><th>OPEX item, year 1</th><th class="n">Rp thousand / month</th></tr>{opx(model.OPEX_M)}<tr class="tot"><td>Total per month (Rp{B["opex_m"]/1e6:.2f}M; Year 1: Rp{B["opex"]["1"]/1e6:.2f}M)</td><td class="n">{B["opex_m"]/1000:,.0f}</td></tr></table>'

def stmt():
    r = [
        row(["Revenue"] + [f1(B["rev"][str(y)]) for y in (1, 2, 3)]),
        row(["Operating cost (+10% a year)"] + [neg(-B["opex"][str(y)]) for y in (1, 2, 3)]),
        row(["Operating profit"] + [neg(B["op"][str(y)]) for y in (1, 2, 3)]),
        row(["Depreciation (CAPEX / 5)"] + [neg(-B["dep"])] * 3),
        row(["Net profit"] + [neg(B["net"][str(y)]) for y in (1, 2, 3)], "tot"),
        row(["Cumulative cash (after CAPEX)"] + [neg(B["cum"][str(y)]) for y in (1, 2, 3)]),
    ]
    return '<table><tr><th>Rp million</th><th class="n">Year 1</th><th class="n">Year 2</th><th class="n">Year 3</th></tr>' + "".join(r) + "</table>"

def sens():
    rows = []
    for nme, k in (("Revenue −20%", "low"), ("Base case", "base"), ("Revenue +20%", "high")):
        x = M[k]
        irr = x["irr"]
        pb = x["payback_years"]
        rows.append(row([nme, f1(x["rev"]["3"]), neg(x["net"]["1"]), neg(x["net"]["3"]), neg(x["npv"]), (f"{irr*100:.1f}%" if irr is not None and irr > -0.5 else "negative"), (f"{pb:.2f} y" if pb else "> 3 y")], "tot" if k == "base" else ""))
    return '<table><tr><th>Scenario</th><th class="n">Revenue Y3</th><th class="n">Net Y1</th><th class="n">Net Y3</th><th class="n">NPV</th><th class="n">IRR</th><th class="n">Payback</th></tr>' + "".join(rows) + "</table>"

chg = '''<table><tr><th style="width:4%">#</th><th style="width:44%">Adjustment to Initial Financial Sheet</th><th>Rationale</th></tr>
<tr><td>1</td><td>Added legal and compliance maintenance (Rp500 thousand/month) to OPEX</td><td>Ensures continuous UU PDP and healthcare compliance coverage</td></tr>
<tr><td>2</td><td>Replaced third-party AI API cost with bandwidth and storage (Rp300 thousand/month)</td><td>All AI inference runs locally on device with zero external AI API calls</td></tr>
<tr><td>3</td><td>Aligned database line item to managed PostgreSQL 17 and Redis 7</td><td>Matches the locked system architecture in Section 6.1</td></tr>
<tr><td>4</td><td>Built revenue bottom-up from paying units × unit price</td><td>Makes growth assumptions auditable across clinics and families</td></tr>
<tr><td>5</td><td>Recomputed net profit, NPV, IRR, payback period, and R/C ratio</td><td>Reflects corrected operating cost and on-device AI savings</td></tr></table>'''

pts = [(0, -B["capex"]), (1, B["cum"]["1"]), (2, B["cum"]["2"]), (3, B["cum"]["3"])]
lo, hi = -150e6, 100e6
W, Hh = 520, 150
X = lambda i: 95 + i * (W - 140) / 3
Y = lambda v: 15 + (hi - v) / (hi - lo) * (Hh - 40)
poly = " ".join(f"{X(i):.0f},{Y(v):.0f}" for i, v in pts)
ticks = "".join(f'<line x1="50" x2="{W-30}" y1="{Y(t*1e6):.0f}" y2="{Y(t*1e6):.0f}" stroke="#ccc"/><text x="46" y="{Y(t*1e6)+4:.0f}" text-anchor="end" font-size="10">{t}</text>' for t in (-150, -100, -50, 0, 50, 100))
labs = "".join(f'<circle cx="{X(i):.0f}" cy="{Y(v):.0f}" r="3.5" fill="#366452"/><text x="{X(i):.0f}" y="{Y(v)-8:.0f}" text-anchor="middle" font-size="10">{v/1e6:.1f}</text><text x="{X(i):.0f}" y="{Hh-12}" text-anchor="middle" font-size="10">{"Start" if i == 0 else "Year %d" % i}</text>' for i, v in pts)
chart = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {Hh}" width="75%" style="display:block;margin:auto;font-family:Times New Roman">{ticks}<line x1="50" x2="{W-30}" y1="{Y(0):.0f}" y2="{Y(0):.0f}" stroke="#000"/><polyline points="{poly}" fill="none" stroke="#366452" stroke-width="2.5"/>{labs}</svg>'

def tc(n, t):
    return f'<div class="tcap">Table {n}. <span>{t}</span></div>'

Bk = f'''<div class="pb app"><h1>Appendix B. Business Frameworks and Complete Financial Projection</h1>
<p class="fmt">This appendix documents REGAIN's complete business model canvas, go-to-market economics, and three-year financial statements. Our B2B2C strategy pairs free patient access at hospital discharge with recurring B2B clinic SaaS and institutional contracts.</p>
<figure><img src="{(ROOT / "lean canvas.png").as_uri()}" style="width:94%;border:0.7pt solid #444"><figcaption><b>Figure B1.</b> REGAIN Lean Canvas outlining problem, customer segments, UVP, channels, cost structure, and revenue streams.</figcaption></figure>
<figure><img src="{(ROOT / "financial projection.jpeg").as_uri()}" style="width:52%;border:0.7pt solid #444"><figcaption><b>Figure B2.</b> Visual financial projection summary and QR access to the recalculating workbook.</figcaption></figure>
<div class="pb">
{tc("B1","Unit prices and projected average paying units (Year 1–Year 3).")}{t1}
{tc("B2","Revenue build-up by stream (Rp million).")}{t1b}
<div class="two"><div>{tc("B3","Capital expenditure (CAPEX).")}{t2}</div><div>{tc("B4","Monthly operating expenditure (OPEX), Year 1.")}{t3}</div></div>
{tc("B5","Projected income statement and cumulative cash flow, base case.")}{stmt()}
<p class="small fmt no-indent">Net present value at 10% discount rate: Rp{f1(B["npv"])} million | IRR: {B["irr"]*100:.1f}% | Payback: {B["payback_years"]*12:.0f} months | Revenue-to-cost ratio: {B["rc"]:.2f}.</p>
<figure>{chart}<figcaption><b>Figure B3.</b> Cumulative cash flow after CAPEX, base case (Rp million).</figcaption></figure>
{tc("B6","Revenue sensitivity analysis (Rp million).")}{sens()}
{tc("B7","Audit log of financial model refinements.")}{chg}
</div></div>'''

# Appendix C: Technical Benchmarks, Accessibility, Risk Register & Medical Advisor Consultation
Ck = '''<div class="pb app"><h1>Appendix C. Technical Benchmarks, Accessibility, Risk Register, and Medical Consultation</h1>
<p class="fmt">This appendix provides detailed benchmark evidence on public datasets, human-centred accessibility specifications, the full FMEA risk register, and clinical safety guidelines established with our medical faculty advisor.</p>
<div class="tcap">Table C1. <span>Benchmark results on public datasets using person-disjoint splits (M1 Pro CPU; 960x540 frames).</span></div>
<table><tr><th style="width:22%">Evaluation Task</th><th style="width:26%">Public Dataset</th><th>Observed Benchmark Result</th><th style="width:22%">Design Implication</th></tr>
<tr><td>Complete vs incomplete rep</td><td>491 exercise clips, 10 volunteers</td><td>Personal AUC 0.94–1.00; population 0.69–0.97; single threshold 0.54–0.77</td><td>Per-patient calibration is core</td></tr>
<tr><td>Stroke compensation</td><td>TRSP (Dolatabadi et al., 2017)</td><td>Personal AUC 0.67; population 0.57; deterministic rules 0.64</td><td>Shown only as gentle cues</td></tr>
<tr><td>Dysarthria screening</td><td>TORGO, 11 speakers</td><td>Generic detector AUC 0.68</td><td>No diagnostic score shown</td></tr>
<tr><td>Speech phrase scoring</td><td>TORGO 261 utterances; synthetic ID</td><td>Whisper-base WER 0.21 control, 0.66 dysarthric; closed-set 10/10 vs 4/10 free ASR</td><td>Closed-set known-text scoring</td></tr>
<tr><td>On-device inference speed</td><td>Browser Web Workers (960x540)</td><td>Pose 28 FPS (lite 62), hand 19 FPS, face 38 FPS; hand found 96–100%</td><td>Real-time without server upload</td></tr></table>

<div class="tcap">Table C2. <span>Human-centred accessibility and safety engineering specifications.</span></div>
<table><tr><th style="width:20%">Requirement</th><th style="width:45%">Implementation Detail</th><th>Verification Scope</th></tr>
<tr><td>Visual readability</td><td>20 px default body text (minimum 18 px), system font scaling, light/dark/high-contrast themes</td><td>Contrast and axe-core checks across 21 screens</td></tr>
<tr><td>Motor reachability</td><td>Touch targets &gt;=56 px, one-handed bottom controls, fullscreen camera, voice commands</td><td>Responsive layout verified from 360 px mobile to desktop</td></tr>
<tr><td>Bilingual access</td><td>Indonesian and English auto-detected with one-tap toggle across 1,811 UI strings</td><td>Automated translation key parity checks</td></tr>
<tr><td>Resilience &amp; privacy</td><td>Plain-language camera/mic/network recovery, IndexedDB outbox, un-ticked consent, BE-FAST 119</td><td>Failure-injection and end-to-end journey checks</td></tr></table>

<div class="tcap">Table C3. <span>Extended FMEA risk register (RPN = Severity x Occurrence x Detectability).</span></div>
<table><tr><th style="width:23%">Risk Event</th><th style="width:7%">RPN</th><th>Engineered Mitigation and Clinical Safeguard</th></tr>
<tr><td>Wrong movement feedback harms or discourages</td><td class="n">210</td><td>Selective abstention when confidence is low; therapist review queue; non-diagnostic wording; planned pilot validation</td></tr>
<tr><td>Low-end phone, lighting, or camera limits</td><td class="n">168</td><td>Automatic lite-model fallback, pre-session framing guard, sample-camera mode, and spoken recovery instructions</td></tr>
<tr><td>Privacy breach or invalid consent</td><td class="n">150</td><td>Zero raw video/audio upload, derived numbers only, explicit consent centre, Argon2id, UU PDP compliance</td></tr>
<tr><td>Regulatory misclassification (SaMD)</td><td class="n">144</td><td>Wellness and exercise-companion claims only, reviewed with medical faculty advisor prior to clinical pilot</td></tr>
<tr><td>Low long-term patient adherence</td><td class="n">120</td><td>Family invite codes, weekly plain-language summaries, short daily plans targeting &gt;=64% adherence (Kim et al., 2024)</td></tr></table>

<h2>C.1 Summary of Consultation with Medical Faculty Advisor</h2>
<p class="fmt">During the design of REGAIN, we consulted our faculty advisor, a lecturer in the Medical Study Program (Program Studi Kedokteran) at our university, to align the platform with clinical stroke rehabilitation realities. Four concrete engineering rules emerged from this consultation. First, REGAIN must never present itself as a diagnostic or prognostic medical device and must state on every result screen that scores are exercise indicators prescribed by the user's therapist. Second, every session must begin with a mandatory symptom screening check, halting immediately if chest pain, sudden severe dizziness, or new neurological weakness appears. Third, the BE-FAST emergency tool must remain strictly one-way toward calling 119 or contacting family and must never reassure a symptomatic user that they are safe. Fourth, because stroke survivors exhibit highly heterogeneous motor compensations, generic AI thresholds are insufficient, validating our decision to pair therapist-labelled personal models with confidence-gated abstention.</p>
</div>'''

html = f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>REGAIN Proposal</title><link rel="stylesheet" href="style.css"></head><body>{cover}{body}{A}{Bk}{Ck}</body></html>'
(H / "proposal.html").write_text(html)
print("html ok")
