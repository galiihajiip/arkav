# ADR-0020: Golden journeys, fake devices, resilience, code splitting and bundle budget

- Status: accepted
- Date: 2026-12-06
- Builds on: ADR-0010 (frontend shell), ADR-0019 (safety)

## Context
Block 16 asks for REGAIN to work in one piece:
- golden user journeys in both languages, both main themes and both extreme text sizes;
- fake devices per module;
- a device matrix;
- performance budgets;
- chaos tests, error boundaries and client error telemetry;
- an accessibility audit.

## Decisions

### 1. Golden journeys in two contrasting variants, not the full product
Each of the six journeys runs twice:
- Indonesian, light theme, smallest text (0.9);
- English, dark theme, largest text (1.6).

The full cross product (2 × 2 × 2 = 8 runs per journey) would triple the suite time. The two variants still exercise
every axis at both ends. Theme × text size × every screen is already covered exhaustively by `a11y.spec.ts` and
`layout.spec.ts`. Variants are applied before the app boots (`useVariant`), so the first paint is already in the right
language, theme and size.

The golden journeys **do not** use the symptom-check bypass. They meet the check the way a person does. Other module
specs use `e2e/test.ts`, which marks today's check as done.

### 2. Fake devices: one "device" per camera or microphone source
Chromium takes one fake camera file per browser launch. A journey that crosses modules opens extra browsers
(`deviceWith`), each signed in as the same person: the cookies and local storage are copied, like the same person on
another phone. The sources are:
- the hand dataset video;
- a seated upper-body video;
- the VR-AOT avatar;
- a synthetic vowel as the microphone;
- face landmarks replayed from dataset photos (`__REGAIN_FACE_REPLAY__`), because no consented face video exists.

Error fixtures (busy camera, refused permission, no camera) are simulated by overriding `getUserMedia` in an init
script. A failed model download is simulated by aborting `/models/*` on a context with service workers blocked.

### 3. Resilience
- **Error boundary per route.** The boundary is keyed by the path, so one broken screen never blocks the others. The
  shell stays, with Emergency, and the boundary card has its own Emergency button. Failed lazy chunks (offline, or a
  new deployment) get "Reload" instead of "Try again".
- **Client error telemetry.**
  - `window.onerror`, `unhandledrejection` and boundary crashes are sent to `POST /api/v1/client-errors`. That
    endpoint is anonymous, schema-strict and rate-limited per IP; it logs `client.error`.
  - Before sending, the device scrubs the report: ids become `:id`, emails, long digit runs and query strings are
    removed.
  - At most 20 reports per page load, with duplicates dropped. Nothing is queued offline.
- **Storage full.** An IndexedDB quota error in the outbox raises an event, and the shell shows a plain banner.
  Practice that cannot be stored is never claimed as saved.
- **Chaos tests** (`chaos.spec.ts`):
  - the API answers 502 for a whole session: the result waits on the device, then "Send now" delivers it once;
  - a 2.5 s delay on every API call: loading state, then content, no errors;
  - an IndexedDB quota error;
  - a crashing screen: the boundary shows and the report reaches the API;
  - telemetry: a thrown error shows up in the API logs.

### 4. Code splitting and the bundle budget
- Module screens load lazily with `React.lazy`. The service worker precaches every chunk, so the screens still open
  offline.
- Home, Auth, Help, Emergency and Settings stay in the first chunk. They are the first screens, or are needed in an
  emergency.
- Result: the first load went from 862 KB (272 KB gzip) to 645 KB (198 KB gzip). What is left is mostly React DOM and
  the two dictionaries.
- **Not done:** loading only the active language's dictionary would save about 40 KB gzip. It would make every
  `t()` call asynchronous at startup, which is a large change for a small gain.
- `scripts/check-bundle.mjs` runs inside `pnpm build`, so `make up` and CI fail when a budget is exceeded:

  | What | Budget |
  |---|---|
  | First load | 215 KB gzip |
  | Each lazy chunk | 130 KB gzip |
  | All JavaScript | 2.7 MB |
  | CSS | 16 KB gzip |

### 5. Device matrix
- Automated: Chromium, WebKit and Firefox on the desktop, an iPhone-sized WebKit and a tablet-sized Chromium. Firefox and desktop WebKit run smoke and `engines.spec.ts` (every main screen renders, Emergency in reach, no page errors); the full a11y sweep stays on Chromium and phone WebKit, because it crashed or raced in those engines under suite load. Camera emulation is Chromium-only.
- Manual: real devices, filled in by the team in `docs/qa/DEVICE_MATRIX.md` (13 checks, FPS read from the stage).

## Consequences
- `make e2e` is longer (two variants × six journeys, plus the chaos tests). Golden journeys can be run alone:
  `pnpm exec playwright test e2e/golden.spec.ts --project=camera-chromium`.
- The session page trusted the server's shape and crashed on a broken response. It is now caught by the boundary.
  Hardening each screen's parsing is left for later; the boundary is the safety net.
