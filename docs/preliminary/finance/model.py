"""REGAIN 3-year financial model (single source of truth for the proposal tables and the Excel workbook).

Structure and unit prices follow the team's own sheet (FINPRO REGAIN.xlsx, Fachri). Corrections made here, and why:
1. "Legal & Compliance Maintenance" (Rp500k/month) was left out of the OPEX total (SUM stopped one row early): included.
2. "Gemini API (AI Coach)" removed: REGAIN's baseline uses no third-party AI API (all models run on the device). Replaced by
   bandwidth and storage for delivering the on-device model files and backups (Rp300k/month).
3. "Supabase" renamed "Managed PostgreSQL + Redis (Jakarta region)": same amount, matches the locked stack (PostgreSQL 17, Redis 7).
4. Revenue is no longer a bare total: it is built from average paying units x the stated prices and reproduces the team's totals
   (Rp150M, Rp270M, Rp405M) exactly.
Everything else (CAPEX 86M, 20 % depreciation, 10 % yearly OPEX growth, 10 % discount rate) is unchanged.
"""
import json

PRICE = dict(premium=79_000, clinic=750_000, inst=35_000, impl=3_000_000)  # Rp per month (impl: one-off)
UNITS = {  # average paying units in the year; implementations = new deployments in the year
    1: dict(premium=65, clinic=5, inst=39, impl=9),
    2: dict(premium=150, clinic=8, inst=90, impl=6),
    3: dict(premium=210, clinic=12, inst=176, impl=8),
}
CAPEX = [
    ("AI and computer vision productisation", 32_000_000), ("Dashboard and reporting system", 9_000_000),
    ("Quality assurance and testing", 12_000_000), ("System integration and deployment", 7_000_000),
    ("Business legal documentation", 5_000_000), ("Privacy policy and legal documentation", 4_000_000),
    ("Intellectual property preparation", 4_000_000), ("Security assessment", 8_000_000), ("Clinical pilot preparation", 5_000_000),
]
OPEX_M = [  # Rp per month, year 1
    ("Container hosting (API, worker, web), Jakarta region", 500_000), ("Managed PostgreSQL + Redis, Jakarta region", 750_000),
    ("DNS, CDN and web application firewall", 200_000), ("Bandwidth and storage: on-device model files, backups", 300_000),
    ("Monitoring and analytics", 400_000), ("Domain and DNS renewal allocation", 30_000), ("Workspace e-mail and documents", 250_000),
    ("AI / machine-learning engineer", 4_000_000), ("Clinical advisor / physiotherapist", 2_500_000), ("Product and customer support", 2_000_000),
    ("Digital marketing", 1_000_000), ("Partnership and outreach", 1_000_000), ("Clinical pilot expenses", 2_500_000),
    ("Productivity software", 750_000), ("Legal and compliance maintenance", 500_000),
]
GROWTH, DISC, LIFE = 0.10, 0.10, 5


def run(rev_factor=1.0):
    rev = {y: sum(UNITS[y][k] * PRICE[k] * (12 if k != "impl" else 1) for k in PRICE) * rev_factor for y in (1, 2, 3)}
    capex = sum(v for _, v in CAPEX)
    opex1 = sum(v for _, v in OPEX_M) * 12
    opex = {1: opex1, 2: opex1 * (1 + GROWTH), 3: opex1 * (1 + GROWTH) ** 2}
    dep = capex / LIFE
    op = {y: rev[y] - opex[y] for y in rev}
    net = {y: op[y] - dep for y in rev}
    cash_ops = {y: net[y] + dep for y in rev}
    cum, c = {}, -capex
    for y in (1, 2, 3):
        c += cash_ops[y]; cum[y] = c
    flows = [-capex] + [cash_ops[y] for y in (1, 2, 3)]
    npv = sum(f / (1 + DISC) ** i for i, f in enumerate(flows))
    # IRR by bisection
    lo, hi = -0.9, 5.0
    f = lambda r: sum(x / (1 + r) ** i for i, x in enumerate(flows))
    irr = None
    if f(lo) * f(hi) < 0:
        for _ in range(200):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if f(lo) * f(mid) > 0 else (lo, mid)
        irr = (lo + hi) / 2
    # payback (years from t0, within 3 years, linear inside the year)
    pay = None
    prev = -capex
    for y in (1, 2, 3):
        if cum[y] >= 0 > prev:
            pay = (y - 1) + (-prev) / cash_ops[y]
            break
        prev = cum[y]
    total_cost = capex + sum(opex.values())
    return dict(rev=rev, opex=opex, capex=capex, dep=dep, op=op, net=net, cash_ops=cash_ops, cum=cum, npv=npv, irr=irr, payback_years=pay,
                rc=sum(rev.values()) / total_cost, peak_deficit=min(cum.values()), opex_m=sum(v for _, v in OPEX_M),
                op_margin={y: op[y] / rev[y] for y in rev}, net_margin={y: net[y] / rev[y] for y in rev},
                breakeven_rev={y: opex[y] + dep for y in rev})


if __name__ == "__main__":
    out = {"base": run(1.0), "low": run(0.8), "high": run(1.2)}
    json.dump(out, open(__file__.replace("model.py", "model.json"), "w"), indent=1, default=float)
    b = out["base"]
    print("revenue", {k: round(v / 1e6, 2) for k, v in b["rev"].items()})
    print("opex", {k: round(v / 1e6, 3) for k, v in b["opex"].items()}, "capex", b["capex"] / 1e6, "monthly", b["opex_m"])
    print("op", {k: round(v / 1e6, 2) for k, v in b["op"].items()}, "net", {k: round(v / 1e6, 2) for k, v in b["net"].items()})
    print("cum cash", {k: round(v / 1e6, 2) for k, v in b["cum"].items()}, "peak", round(b["peak_deficit"] / 1e6, 2))
    print("NPV", round(b["npv"] / 1e6, 2), "IRR", round(b["irr"], 4), "payback yrs", round(b["payback_years"], 2), "months", round(b["payback_years"] * 12, 1), "R/C", round(b["rc"], 3))
    for k in ("low", "high"):
        x = out[k]; print(k, "rev", {y: round(v / 1e6, 1) for y, v in x["rev"].items()}, "net", {y: round(v / 1e6, 1) for y, v in x["net"].items()}, "NPV", round(x["npv"] / 1e6, 1), "IRR", x["irr"] and round(x["irr"], 3), "payback", x["payback_years"] and round(x["payback_years"], 2))
