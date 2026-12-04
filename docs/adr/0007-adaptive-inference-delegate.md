# ADR-0007: Adaptive inference delegate (GPU first, automatic CPU fallback)

- Status: accepted
- Date: 2026-12-05

## Context
Measured round trip per frame in Chromium (hand landmarker in a Web Worker, M1 Pro):
real GPU (Metal/ANGLE) ≈ 30–36 ms; WASM CPU ≈ 54–66 ms; **GPU delegate on software rendering (SwiftShader) ≈ 430–500 ms,
i.e. 2 FPS**. Devices whose WebGL is software-backed or blocklisted exist among older laptops and low-end phones.
Initialising the CPU delegate again inside the same worker after closing GPU instances was unreliable.

## Decision
1. Start with the GPU delegate; if creating it fails, the worker falls back to CPU immediately.
2. After 3 warm-up frames, measure the median **round trip** (main thread post → result, i.e. what the user feels) over 8
   frames; if it exceeds 120 ms, terminate the worker and start a fresh one on CPU.
3. Frames are sent one at a time (backpressure): when inference is slow, frames are skipped instead of queued.

## Evidence
Software-GPU Chromium: 2 FPS → **12 FPS** after the automatic switch. Real GPU stays on GPU (15 FPS, capped by the 15 fps
test camera; 30 ms inference ≈ 30 FPS capacity). E2E perf matrix: `REGAIN_PERF=1 pnpm exec playwright test e2e/perf.spec.ts`.

## Consequences
The HUD shows the active delegate; telemetry of the chosen delegate per device can inform the default later.
