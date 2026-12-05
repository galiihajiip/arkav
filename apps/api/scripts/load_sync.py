"""Load sanity for offline sync: many patients upload sessions concurrently; ~10% of uploads are duplicates (a phone
retrying after a flaky connection). Passes only with zero errors and exactly one stored copy of every session.

Usage (inside the api container, see `make load`): python scripts/load_sync.py --base http://127.0.0.1:8001
"""

from __future__ import annotations

import argparse
import asyncio
import json
import random
import statistics
import sys
import time
import uuid
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tests import factories as f  # noqa: E402


async def wait_ready(c: httpx.AsyncClient) -> None:
    for _ in range(60):
        try:
            if (await c.get("/ready")).status_code == 200:
                return
        except httpx.TransportError:
            pass
        await asyncio.sleep(0.5)
    raise SystemExit("server not ready")


async def main(a: argparse.Namespace) -> int:
    limits = httpx.Limits(max_connections=a.concurrency, max_keepalive_connections=a.concurrency)
    async with httpx.AsyncClient(base_url=a.base, timeout=60, limits=limits) as c:
        await wait_ready(c)
        patients = []
        for i in range(a.patients):
            r = await c.post(
                "/api/v1/auth/register",
                json={
                    "role": "patient",
                    "display_name": f"Load {i}",
                    "email": f"load-{uuid.uuid4().hex[:10]}@example.com",
                    "password": "load-test-password",
                    "transport": "bearer",
                },
            )
            r.raise_for_status()
            h = {"Authorization": f"Bearer {r.json()['token']}"}
            pid = r.json()["user"]["id"]
            (
                await c.post(
                    f"/api/v1/patients/{pid}/consents",
                    headers=h,
                    json={"kind": "cloud_sync", "granted": True},
                )
            ).raise_for_status()
            patients.append((pid, h))

        rng = random.Random(1)
        jobs = []
        for _ in range(a.uploads):
            pid, h = rng.choice(patients)
            body = {"sessions": [f.session(n_attempts=3, n_reps=10)], "symptom_checks": [f.symptom()]}
            jobs.append((pid, h, body))
        dups = [jobs[i] for i in rng.sample(range(len(jobs)), k=len(jobs) // 10)]
        jobs += dups
        rng.shuffle(jobs)

        sem = asyncio.Semaphore(a.concurrency)
        lat: list[float] = []
        errors: list[str] = []
        statuses: dict[str, int] = {}

        async def one(pid, h, body):
            async with sem:
                t = time.perf_counter()
                try:
                    r = await c.post(f"/api/v1/patients/{pid}/sync", headers=h, json=body)
                except httpx.HTTPError as e:
                    errors.append(type(e).__name__)
                    return
                lat.append((time.perf_counter() - t) * 1000)
                if r.status_code != 200:
                    errors.append(f"{r.status_code}:{r.text[:120]}")
                    return
                for res in r.json()["results"]:
                    statuses[res["status"]] = statuses.get(res["status"], 0) + 1

        t0 = time.perf_counter()
        await asyncio.gather(*[one(*j) for j in jobs])
        wall = time.perf_counter() - t0

        stored = 0
        for pid, h in patients:
            cursor = None
            while True:
                r = await c.get(
                    f"/api/v1/patients/{pid}/sessions",
                    params={"limit": 100, **({"cursor": cursor} if cursor else {})},
                    headers=h,
                )
                stored += len(r.json()["items"])
                cursor = r.json()["next_cursor"]
                if not cursor:
                    break

    lat.sort()
    out = {
        "uploads": len(jobs),
        "unique_sessions": a.uploads,
        "duplicates": len(dups),
        "concurrency": a.concurrency,
        "patients": a.patients,
        "reps_per_upload": 30,
        "wall_s": round(wall, 2),
        "throughput_rps": round(len(jobs) / wall, 1),
        "latency_ms": {
            "p50": round(statistics.median(lat), 1),
            "p95": round(lat[int(0.95 * (len(lat) - 1))], 1),
            "max": round(lat[-1], 1),
        }
        if lat
        else None,
        "errors": len(errors),
        "error_samples": errors[:5],
        "item_statuses": statuses,
        "sessions_stored": stored,
    }
    print(json.dumps(out, indent=1))
    if a.out:
        await asyncio.to_thread(Path(a.out).write_text, json.dumps(out, indent=1) + "\n")
    ok = not errors and stored == a.uploads
    print("LOAD OK" if ok else "LOAD FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8001")
    ap.add_argument("--patients", type=int, default=25)
    ap.add_argument("--uploads", type=int, default=400)
    ap.add_argument("--concurrency", type=int, default=300)
    ap.add_argument(
        "--out", help="also write the result JSON here (path inside the container, e.g. /app/...)"
    )
    raise SystemExit(asyncio.run(main(ap.parse_args())))
