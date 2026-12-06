# Device matrix (Block 16)

Two parts: what the automated suite covers on every run, and a manual checklist for **real devices** that teammates
fill in (the camera, microphone, motion sensors, fullscreen and installation behave differently on real hardware and
cannot be proven with emulation). Add a row per device; attach screenshots under `docs/qa/screens/<device>/`.

## 1. Automated (Playwright, `make e2e`)

| Project | Engine | Viewport | What runs |
|---|---|---|---|
| camera-chromium | Chromium + fake camera (dataset hand video) + fake mic | Desktop | Golden journeys (×2 variants), chaos, safety, exercise, hand, face, journey, roles, personal, perf |
| camera-arm-chromium | Chromium + seated upper-body video | Desktop + phone portrait/landscape + laptop | Upper-limb module |
| camera-avatar-chromium | Chromium + VR-AOT avatar | Desktop | Mirror therapy, watch-imagine-do |
| camera-adl-chromium | Chromium + "move can" avatar | Desktop | Daily activities |
| speech-chromium | Chromium + vowel / spoken items | Desktop | Speech module |
| desktop-chromium | Chromium | 1280×720 + layout matrix 360→1920 | Smoke, a11y (3 themes × 2 text sizes), layout, tools, cognition, coach, progress |
| desktop-firefox | Firefox | 1280×720 | Smoke, every main screen renders (`engines.spec.ts`) |
| desktop-webkit | WebKit (Safari engine) | 1280×720 | Smoke, every main screen renders (`engines.spec.ts`) |
| phone-webkit | WebKit | iPhone 15 | Smoke, a11y, tools, cognition, coach, progress |
| tablet-chromium | Chromium | Galaxy Tab S9 | Smoke, a11y, tools, cognition, coach, progress |

Not automatable here: real camera/mic hardware and permission prompts, iOS standalone PWA, Web Bluetooth/Serial,
motion sensors (simulated with synthetic `deviceorientation` events), real-device FPS.

## 2. Manual checklist for real devices

Open `https://<laptop LAN IP>` (see README, `make certs` / `make lan-ip`). Sign in with a demo account
(`budi@demo.example.com`, password in `apps/api/app/seed.py`). Mark each cell ✅ / ⚠️ (works with a note) / ❌, with
the note. FPS is shown in the corner of the camera stage (`… FPS`); write the steady value after 20 s.

| # | Check | How |
|---|---|---|
| 1 | Install | Chrome: "Install"; iPhone: Share → Add to Home Screen; opens without the browser bar |
| 2 | Camera exercise | Home → first plan item → symptom check → Start: fullscreen, framing hint, reps counted, voice coach audible |
| 3 | FPS | Value on the stage after 20 s (hand exercise) |
| 4 | Upper limb | "Extending the elbow", seated, phone on a table: pose found, reps counted |
| 5 | Face check | Face → Face check: 6 steps complete, result shown, "not a diagnosis" |
| 6 | Speech | Speech → "aaa": record, result, playback audible |
| 7 | Mirror | Mirror → Start: reflection correct (move your healthy hand, the other side mirrors it) |
| 8 | Emergency | From a camera stage tap Emergency: Emergency page; "Call 119" opens the dialler |
| 9 | Offline | Airplane mode → do an exercise → "waiting to be sent" → online → sent |
| 10 | Text size & theme | Settings: largest text + dark: no sideways scrolling, buttons not cut |
| 11 | Voice commands | Settings → voice commands on; during an exercise say "berhenti" |
| 12 | Phone as a sensor | Phone sensor → Start: angle changes as the phone tilts (iPhone asks permission) |
| 13 | Notifications | Settings → notifications on; family account receives an alert notification |

| Device (model, OS, browser) | Tester, date | 1 | 2 | 3 (FPS) | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| iPhone (iOS ≥ 17, Safari) | | | | | | | | | | | | | | | |
| iPad (iPadOS, Safari, split view) | | | | | | | | | | | | | | | |
| Android phone (Chrome), mid-range | | | | | | | | | | | | | | | |
| Android tablet (Chrome) | | | | | | | | | | | | | | | |
| Windows laptop (Chrome or Edge, webcam) | | | | | | | | | | | | | | | |
| MacBook (Safari and Chrome) | | | | | | | | | | | | | | | |

Status 2026-12-06: the automated part runs on every `make e2e`. **No real device has been filled in yet**: this needs
the team's phones (acceptance asks for at least 4).
