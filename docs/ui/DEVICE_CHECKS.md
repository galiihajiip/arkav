# Real-device checks (team)

Automated tests cover Chromium (desktop, Android tablet emulation, camera with a dataset video, fullscreen asserted)
and WebKit (iPhone 15 emulation, no camera). Camera fullscreen, wake lock, permission prompts and installation have
to be confirmed on real phones. Open `https://<laptop LAN IP>` (README "Open it on a phone"), run each check, and note
the result and device here (a photo or screen recording in the team drive is ideal).

| Check | Chrome desktop (Win/Mac) | Android Chrome | iPhone Safari | iPad Safari |
|---|---|---|---|---|
| Install: Chrome shows "Install app" / iOS Share → Add to Home Screen; opens without browser bars | ✅ Chromium installability (automated) | ☐ | ☐ | ☐ |
| Exercise → Start: the stage fills the whole screen (fullscreen; iOS: edge to edge, no bars when installed) | ✅ automated (`document.fullscreenElement`) | ☐ | ☐ | ☐ |
| Screen stays on during an exercise (wake lock) | ☐ | ☐ | ☐ | ☐ |
| Rotate the phone during an exercise: the stage re-lays out, counting continues | — | ☐ | ☐ | ☐ |
| Press Home or take a call mid-exercise, come back: "Paused", then the camera resumes | ☐ | ☐ | ☐ | ☐ |
| Block the camera in the prompt: the stage shows the steps for this browser; follow them; Try again works | ✅ simulated (automated) | ☐ | ☐ | ☐ |
| Front camera is used; Switch camera works where there are two | ☐ | ☐ | ☐ | ☐ |
| Mirrored preview: raising your right hand moves the hand on the right of the screen; the side picker "Right" counts it | ☐ | ☐ | ☐ | ☐ |
| Settings → Text size 32 px and High contrast: everything readable, nothing cut off | ✅ automated | ☐ | ☐ | ☐ |
| Voice guidance speaks Indonesian (and English after switching) | ☐ | ☐ | ☐ | ☐ |
| Voice commands: say "berhenti" during an exercise → it stops; "Saya dengar: …" shows | ☐ | ☐ | ☐ (Safari 14.1+) | ☐ |
| Airplane mode after one exercise: practise again, then reconnect → "waiting to be sent" disappears | ✅ automated (offline E2E) | ☐ | ☐ | ☐ |
| FPS / GPU-CPU shown in the stage corner (note the numbers) | 15 FPS CPU (fake camera) | ☐ | ☐ | ☐ |

| Hand module: record the healthy hand (3 takes), then open the affected hand: the small hand picture fills per finger | ✅ automated (fake camera) | ☐ | ☐ | ☐ |
| Thumb to each fingertip: touching the index lights it and asks for the middle finger | ☐ | ☐ | ☐ | ☐ |
| Pinch & hold 3 s counts; tapping shows taps per second in the results | ☐ | ☐ | ☐ | ☐ |
| Catch the Butterfly: pinch over the butterfly, carry, open over the flower | ☐ | ☐ | ☐ | ☐ |

| Arm, seated, phone propped in front: raise the arm to the side; counts and "Boosted" badge when chosen | ✅ automated (side-view clip) | ☐ | ☐ | ☐ |
| Posture reminders turned on: lean toward the camera → a gentle reminder after a moment (never during rest) | ☐ | ☐ | ☐ | ☐ |
| Sit-to-stand: Start stays disabled until "A helper is next to me" is on | ✅ automated (unit/UI) | ☐ | ☐ | ☐ |
| Pop the Bubbles: bubbles within reach; Raise the Balloon: lift to the line and hold | ☐ (balloon automated) | ☐ | ☐ | ☐ |
| A coat or another person behind you: counting pauses with "We lost you on camera" instead of measuring it | ☐ | ☐ | ☐ | ☐ |
| Face check with a real camera: six steps complete in good light; first result says "starting point" | ☐ (landmark replay automated) | ☐ | ☐ | ☐ |
| Face check with glasses, with a headscarf (hijab), with a beard: no false "covered" hint; result "similar" on a repeat | ☐ | ☐ | ☐ | ☐ |
| Face check in a dim room / with a second person in view: "too dark" / "only you" hints appear and nothing is recorded | ☐ | ☐ | ☐ | ☐ |
| Consented volunteer: five good-day checks, then one with a simulated one-sided droop → "very different", call 119 shown | ☐ | ☐ | ☐ | ☐ |
| Face exercise (smile, eyebrows, puff cheeks): reps count; symmetry meter moves when one side is held back | ☐ (smile automated) | ☐ | ☐ | ☐ |
| Speech: microphone permission prompt appears once; "aaa" recording stops by itself after you stop | ✅ automated (fake mic) | ☐ | ☐ | ☐ |
| Speech: first word check shows "Preparing word recognition… %" then works offline the next day (airplane mode) | ☐ | ☐ | ☐ | ☐ |
| Speech: time from "Done speaking" to the result for a read sentence (note the phone model; target ≤ 5 s) | ☐ | ☐ | ☐ | ☐ |
| Speech: a real Indonesian voice reading "Saya mau minum air putih." shows most words as clear; mumbling shows unclear words | ☐ | ☐ | ☐ | ☐ |
| Speech: noisy room (TV on) shows "The room is a bit noisy" | ☐ | ☐ | ☐ | ☐ |
| Speech on iPhone: recording works after tapping Record (Safari audio unlock), and replay plays | ☐ | ☐ | ☐ | ☐ |
| Mirror (arm), affected left and right: reflection lines up with the shoulders (no double shoulder), nudge buttons move the line | ✅ automated (avatar camera, pixel check) | ☐ | ☐ | ☐ |
| Mirror frame rate during a set (shown bottom left; note the phone model; target ≥ 24 fps) | ☐ (≥ 20 headless) | ☐ | ☐ | ☐ |
| Mirror (hand), both hands on a table, phone propped landscape: the seam sits between the hands; own turn measures the affected hand | ☐ | ☐ | ☐ | ☐ |
| Mirror: a volunteer reports how the reflection feels (natural / odd / dizzy); the comfort question is answered | ☐ | ☐ | ☐ | ☐ |
| Watch–imagine–do: example video plays offline after first view (airplane mode); a real person copying "Reach up high" scores clearly higher than doing a different gesture | ☐ (avatar automated) | ☐ | ☐ | ☐ |
| Brain practice at the largest text on a 360 px phone: every square ≥ 56 px, no sideways scroll | ✅ automated (WebKit) | ☐ | ☐ | ☐ |
| Brain practice, hand pointing: the cursor follows the index finger and a 1.2 s hold presses a square | ☐ | ☐ | ☐ | ☐ |
| Brain practice with a therapist: a patient with known left neglect gets the left-side note and the red start line | ☐ | ☐ | ☐ | ☐ |
| Personal model: therapist labels 10 movements live on a tablet; patient then sees "like practised" / "therapist will look" lines on a phone | ✅ automated (fake camera) | ☐ | ☐ | ☐ |
| ADL cup to the mouth with a real empty plastic cup: the cup is found (or tap fallback), each drink counted, put-down detected | ☐ (avatar can automated) | ☐ | ☐ | ☐ |
| ADL with the camera at chest height on a 360 px phone: head, hand and table all in view; overlay rings land on the object | ☐ | ☐ | ☐ | ☐ |
| Communication board on a phone with the sound on: every tile speaks in Indonesian and English; urgent tiles chime | ☐ (speech not audible in CI) | ☐ | ☐ | ☐ |
| Reminders: allowed notifications appear at the time while the installed app is open; missed ones show on opening | ☐ | ☐ | ☐ | ☐ |
| Phone strapped to the forearm (Android Chrome, iPhone Safari with motion permission): 10 elbow bends counted, range within ±15° of a goniometer | ☐ | ☐ | ☐ | ☐ |
| Function test by pinch in the air on a laptop camera: picking up and dropping blocks is reliable | ☐ | ☐ | ☐ | ☐ |
| EMG over Web Serial / Bluetooth with a battery hobby sensor (if the team has one) | ☐ | ☐ | ☐ | ☐ |
| Web Push on Android Chrome: allow → a caregiver receives "Ada pemberitahuan baru" for a high-pain report; tapping opens REGAIN | ☐ (server path tested with a fake sender) | ☐ | ☐ | ☐ |
| Web Push on iPhone (installed to Home Screen, iOS 16.4+): permission prompt from the toggle, notice arrives | ☐ | ☐ | ☐ | ☐ |
| Quiet hours: a non-urgent notice reported at 22:00 WIB arrives after 07:00; a red-flag answer arrives at once | ☐ (unit-tested) | ☐ | ☐ | ☐ |
| PDF report opens in the phone's PDF viewer and prints on A4; Indonesian and English | ☐ (parsed in tests) | ☐ | ☐ | ☐ |
| CSV opens in Excel / Google Sheets with correct columns (UTF-8, no garbled Indonesian text) | ☐ | ☐ | ☐ | ☐ |

Known platform limits:
- iPhone Safari has no element fullscreen, so the stage is edge to edge; it is fully clean only when installed to the
  Home Screen.
- Background upload while the app is closed works only in Chromium. iOS uploads when the app is opened.
- Orientation lock works only in Android fullscreen.
