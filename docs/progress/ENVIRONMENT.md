# Development environment (lead machine)

Checked 2026-12-04.

| Item | Value | Status |
|---|---|---|
| OS | macOS 26.2 (25C56), arm64 | OK |
| CPU / GPU | Apple M1 Pro (Metal / MPS available for PyTorch) | OK |
| RAM | 16 GB | OK, but avoid running large ASR models + full Docker stack + browser tests at once |
| Disk free | 85 GB after pruning (was 26 GB) | OK. Pruned Docker build cache (45 GB) and unused images (27.6 GB) on 2026-12-04 |
| Docker | Docker Desktop 29.6.2 | OK |
| git / gh | 2.55.0 / 2.96.0 | OK |
| Node / npm / pnpm | 26.8.2 / 11.19.1 / 11.18.0 | OK (some reference repos pin Node 20–22; use containers or `fnm`/`nvm` if needed) |
| Python | 3.13.13 (miniforge), 3.12.16 (uv), 3.11.16 | OK |
| uv | 0.13.8 | OK |
| ffmpeg | 9.1 (Homebrew) | OK |
| Browsers | Google Chrome, Safari | Firefox/Edge not installed (Playwright can supply Chromium/WebKit/Firefox engines) |
| Claude Code | 2.1.220 | OK |

## Actions for the team
- Done 2026-12-04: ffmpeg installed, Python 3.12 installed via uv, Docker build cache and unused images pruned.
  Pruned images are re-pulled automatically by `docker compose` when needed.
- Real-device testing: at least one iPhone/iPad and one Android phone in the team for Blocks 06/16.

## Headless WebKit and a sleeping display (Block 12)
On macOS, when the display goes to sleep (Energy settings: display sleep 10 min), Playwright's headless WebKit can no
longer click anything: every click fails with "`<html>` intercepts pointer events", even on a one-button page, while
Chromium is unaffected. The `phone-webkit` project then fails 7 tests (smoke + cognition). `make e2e` now wraps
Playwright in `caffeinate -d -i -u`; when running `pnpm exec playwright test` directly, run `caffeinate -u -t 2` first or
keep the display awake.
