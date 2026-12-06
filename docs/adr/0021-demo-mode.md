# ADR-0021: Demo mode, presenter path and the sample camera

- Status: accepted
- Date: 2026-12-06
- Builds on: ADR-0008 (auth), ADR-0020 (fake devices)

## Context
The pitch is 5 minutes with a live demo that must not fail (Functionality 25%), in a venue whose camera, light and
Wi-Fi we do not control. Switching between the patient, family and therapist views must take seconds. The demo
password must not be typed on stage.

## Decisions
1. **Server-side demo mode, off by default.**
   - `REGAIN_DEMO_MODE=true` is set only by `make demo`.
   - `GET /api/v1/demo` says whether demo mode is on.
   - `POST /api/v1/demo/login {account}` signs in to one of four fixed synthetic accounts.
   - It requires `is_synthetic` and the `demo.example.com` address, so it can never reach a real account. When demo
     mode is off it answers 404.
   - Not chosen: putting the demo password in the web app (it would ship to every user).
2. **Presenter page `#/demo`.** Seven steps tell the story in about 3 minutes; each step signs in and opens the screen.
   The top bar shows **"DEMO · data contoh"** while demo mode is on.
3. **Sample camera.** A local example clip is drawn on a canvas, and `canvas.captureStream()` becomes the "camera".
   - The stage shows a "Sample camera" badge.
   - The AI pipeline is the real one, so this is not a recording of a result.
   - Not chosen: `video.captureStream()`, which Safari lacks; and a pre-recorded result video, which would be
     dishonest and is used only as the last-resort backup in the script.
4. **Demo story in the seed.** On top of three weeks of practice:
   - Budi has a multi-module programme (with the arm boost), emergency details, a therapist note and a week of
     journal entries;
   - Wati reported pain 8/10 yesterday, so she leads the therapist's triage list.

   All of it is synthetic, idempotent and relative to today.

## Consequences
- `make up` turns demo mode off again. `e2e/demo.spec.ts` skips unless the stack runs in demo mode.
- The sample clips for hand and arm come from a dataset whose licence is unconfirmed. They are local-only
  (`make exemplars`) and never committed. The avatar clips (VR-AOT, CC BY 4.0) are the fallback.
