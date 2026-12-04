# Development environment (lead machine)

Checked 2026-12-04.

| Item | Value | Status |
|---|---|---|
| OS | macOS 26.2 (25C56), arm64 | OK |
| CPU / GPU | Apple M1 Pro (Metal / MPS available for PyTorch) | OK |
| RAM | 16 GB | OK, but avoid running large ASR models + full Docker stack + browser tests at once |
| Disk free | **26 GB (94% used)** | ⚠️ Blocker risk. Docker already holds ~63 GB images + 45 GB build cache |
| Docker | Docker Desktop 29.6.2 | OK |
| git / gh | 2.55.0 / 2.96.0 | OK |
| Node / npm / pnpm | 26.8.2 / 11.19.1 / 11.18.0 | OK (some reference repos pin Node 20–22; use containers or `fnm`/`nvm` if needed) |
| Python | 3.13.13 (miniforge), 3.11.16 | OK; **3.12 missing** (several repos pin 3.10–3.12, e.g. MediaPipe 0.10.14 `mp.solutions`) → use `uv python install 3.12` (user-level, no sudo) |
| uv | 0.13.8 | OK |
| ffmpeg | **missing** | Needed for `.y4m`/`.wav` fake-device fixtures and video processing → `brew install ffmpeg` |
| Browsers | Google Chrome, Safari | Firefox/Edge not installed (Playwright can supply Chromium/WebKit/Firefox engines) |
| Claude Code | 2.1.220 | OK |

## Actions for the team
1. `brew install ffmpeg`
2. `uv python install 3.12`
3. Free disk space before Block 02/03 (model downloads + images will need ~20–40 GB). Docker reports ~27 GB
   reclaimable images and ~21 GB reclaimable build cache:
   - `docker builder prune` (unused build cache; safe for other projects, they just rebuild slower)
   - `docker image prune -a` removes **all images not used by a container**, including other projects' images. Review first.
   - `~/Library/Caches` is 13 GB.
4. Real-device testing: at least one iPhone/iPad and one Android phone in the team for Blocks 06/16.
