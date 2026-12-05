# Screen inventory (Block 06)

Each screen lists its route, who sees it, the states it handles, and its i18n key prefix (all copy is in
`packages/i18n/src/{id,en}.ts`). Every screen has the persistent top bar (language switch, Help, Emergency) and the
navigation, except the fullscreen camera stage.

| # | Screen | Route | Who | States handled | Keys |
|---|---|---|---|---|---|
| 1 | Welcome | `#/selamat-datang` | signed out | default, offline banner, update banner | `welcome.*` |
| 2 | Sign in | `#/masuk` | signed out | empty, validation, wrong credentials, rate limited, offline/timeout, busy | `auth.*`, `errors.*` |
| 3 | Register | `#/daftar` | signed out | role missing, field errors, invalid phone/email, account exists, offline, busy | `auth.*`, `role.*` |
| 4 | Onboarding (7 steps) | `#/mulai` | new patient | about you, difficulties, display, privacy (explicit opt-in), family invite (code, copy, share), device check, done; save error on each step; back | `onb.*`, `consent.*`, `invite.*`, `check.*` |
| 5 | Patient home | `#/` | patient | loading plan, therapist programme, default plan, unsupported exercise ("coming soon"), this-week stats, empty week, offline account, install prompt (Chromium) / iOS add-to-home instructions | `home.*`, `install.*` |
| 6 | Exercise setup | `#/latihan` | everyone (guest allowed) | choose exercise and side, safety note, framing tip, voice-command tip | `ex.*` |
| 7 | Camera stage | `#/latihan` (fullscreen) | everyone | starting camera, loading AI, framing (silhouette + hint, auto-start, "I am ready"), calibration countdown, running (count, progress, cue, quality hint), paused (app hidden), heard transcript; errors: permission denied (+ per-browser steps), no camera, busy, unplugged/revoked, insecure, unsupported, AI model failed; switch camera | `cam.*`, `quality.*`, `media.fix.*`, `voice.*` |
| 8 | Exercise done | `#/latihan` | everyone | saved + queued, saved on device (guest / no consent), how did it feel (pain → advice), again, home | `ex.done*`, `ex.feeling*` |
| 9 | Progress | `#/progres` | patient | loading, empty, first week vs this week, recent list (sent / device only) | `progress.*` |
| 10 | Settings | `#/pengaturan` | everyone | display (language, text size + auto, theme, voice, voice commands, controls side), camera/mic check, privacy (4 consents), family invite, install, account (sign out, export, delete with confirmation), signed-out variant, version | `settings.*`, `consent.*` |
| 11 | Help | `#/bantuan` | everyone | phone placement, permission fixes (this browser + others), voice commands, offline, connection check (ok/fail reason), about | `help.*`, `hello.*` |
| 12 | Emergency (BE-FAST) | `#/darurat` | everyone | call 119 first, B-E-F-A-S-T checklist, positive → call again + notify family (consent / no consent / sent / queued offline), onset time recorder, read aloud | `sos.*` |
| 13 | Caregiver/therapist home | `#/` | caregiver, therapist | loading, error + retry, no patients (how to link), list with last practice and open alerts, unverified therapist notice | `member.*` |
| 14 | Patient detail | `#/pasien/:id` | linked caregiver/therapist | loading, error/not visible, open alerts + acknowledge, recent sessions, synthetic data notice | `member.*` |
| 15 | Link with code | `#/tautkan` | caregiver, therapist | empty, invalid/expired code, wrong role, already linked, done | `link.*` |
| 16 | Component gallery | `#/galeri` | designers, tests | every component in the live theme and text size | `gallery.*` |
| 17 | Not found | any unknown route | everyone | — | `notFound.*` |

App-wide banners: offline; uploads waiting (count, reason, send now; consent missing); a new version is available
(update or later, never during an exercise).

Planned screens (later blocks): hand/arm/face/speech/cognition/mirror modules (Blocks 08–12B), therapist dashboard and
programme editor, reports (Block 14), symptom check before sessions and red-flag flow (Block 15).
