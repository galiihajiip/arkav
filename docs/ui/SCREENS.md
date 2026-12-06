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

| 18 | Hand games | `#/permainan` | everyone (guest allowed) | choose game (Bloom / Catch), side, starting level; quick calibration when none is stored; playing (flower opening + hold ring / butterfly, cursor, flower drop zone), level up/down message, caught/dropped/bloomed messages; finished (successes, level change, saved/queued/device only) | `game.*` |
| 19 | Session detail | `#/sesi/:id` | patient, linked caregiver/therapist | per-attempt counts and summary, landmark replay (play/pause/scrub), per-rep table (ROM, hold, LDLJ, tremor, match/finger, personal score), therapist labels (verified therapist only), not visible/error | `session.*`, `label.*` |

Block 08 additions to existing screens:
- **Exercise setup**: healthy-hand reference card (record / recorded on date / record again) and side hint.
- **Camera stage**: reference capture (take n of 3, countdown), live hand diagram (open hand, finger spread), and the
  thumb-opposition target finger.
- **Exercise done**: results card (hand picture vs healthy hand, complete/almost, smoothness and steadiness in words,
  hold time, tapping speed) and "Play a hand game".
- **Patient home**: hand games card.
- **Patient detail (therapist)**: sessions link to the detail screen, plus the programme editor (add/remove exercises
  and games; sets, reps, level, days/week; notes; saved as a new version).

Block 09 additions:
- **Exercise setup**:
  - hand and arm/activity groups;
  - camera position choice (hand on the table / upper body visible) for exercises that support both;
  - side-view advice for forward movements;
  - caregiver confirmation switch that gates "Start" for sit-to-stand;
  - options card: posture reminders (trial, off by default), movement boost (off / 1.5× / 2×), and healthy-arm
    recording for symmetry;
  - optional example video.
- **Camera stage**:
  - healthy-arm recording countdown;
  - "Boosted 1.5×" badge;
  - posture reminder text (only when turned on);
  - "We lost you on camera" when the pose jumps away from the person.
- **Exercise done**: symmetry vs the healthy arm.
- **Hand games screen** becomes **games**, with arm games Pop the Bubbles and Raise the Balloon and the movement boost.
- **Programme editor**: per-item posture reminders and movement boost.

Block 10 additions (`#/wajah`, `apps/web/src/screens/Face.tsx`):
- **Home**: a "Face" card. Face exercises in a therapist's programme open the face screen.
- **Face menu**: face check (privacy note: images never stored or sent), face exercises, and an always-visible
  "Sudden facial droop? Call 119 now" banner.
- **Face check stage** (fullscreen, mirrored): "Step n of 6" with the expression cue (spoken), a quality hint (no face,
  only you, covered, turn/tilt, dark, blurry) or a capture progress bar; overlay lines for eyes, mouth and midline.
- **Face check result**:
  - first / similar / different / very different;
  - "very different" makes "Call 119" the primary action, with a BE-FAST link;
  - "different" shows a warning with a BE-FAST link;
  - the regions that changed most and the number of earlier checks;
  - "not a diagnosis" every time;
  - never "normal".
- **Face exercise setup**: movement (5), weaker side (right/left/not sure), mirror note.
- **Face exercise stage**: calibration then reps, rep counter, and a symmetry meter (weaker ÷ stronger side).
- **Face exercise done**: reps, left–right evenness, and saved status.

Block 11 additions (`#/bicara`, `apps/web/src/screens/Speech.tsx`):
- **Home**: a "Speech" card; speech items in a therapist's programme open that task.
- **Speech menu**: start a full session (about 5 minutes); or one task (long "aaa", "pa-ta-ka", reading aloud,
  meaningful phrase, naming pictures, sing the phrase, tell us about today). It also shows the privacy note (audio stays
  on the device) and "not a diagnosis; sudden slurred speech → call 119".
- **Task page** ("Part n of N"):
  - large prompt: sentence, phrase, emoji picture, or high/low syllable boxes;
  - "Listen to an example" (TTS);
  - a large Record button;
  - 3-2-1 countdown;
  - recording with a level meter and "Done speaking"; it also stops by itself;
  - "Preparing word recognition (once only) n%" while Whisper loads;
  - plain microphone errors.
- **Task result**:
  - vowel: seconds held, best so far, steadiness;
  - pa-ta-ka: syllables, speed, rhythm;
  - reading: "Words heard clearly: n of N" with word chips;
  - phrase: clarity % with clear / not-yet-clear words and "practise these words";
  - naming: correct, or a gentle hint with the answer;
  - melody: notes matched and on the beat;
  - free speech: rate and pauses, with what was heard (shown only);
  - "Play my recording", "Play the example", "Try again" (no penalty);
  - noise, too-loud and no-voice messages.
- **Session finished**: a summary per task and the saved status.

Planned screens (later blocks): cognition/mirror modules (Blocks 12–12B), therapist dashboard and
programme editor, reports (Block 14), symptom check before sessions and red-flag flow (Block 15).

Block 12 additions:
- **Home**: a "Mirror therapy" card (Mirror · Watch examples) and a "Brain practice" card; mirror, `aot_*` and `cog_*`
  items in a therapist's programme open the right screen.
- **Brain practice** (`#/otak`, `screens/Cognition.tsx`):
  - **Menu:** full session (about 8 minutes, four games); one game (pattern memory, finding pictures, remembering an
    order, daily task order, colours and words · harder); the "Point with a finger in front of the camera" toggle;
    the "not a health test" note.
  - **Game page:** "Game n of N · Round r of R · Level l"; Listen (TTS) and Stop.
  - **Boards:**
    - pattern memory: a grid that lights up, then "Now touch the squares that were lit" and Done;
    - finding pictures: "Find every cat 🐱 · 3 more" and "I can't find any more";
    - remembering an order: one big picture at a time, then numbered slots, picture choices and "Remove the last one";
    - daily task order: the placed steps listed in order, step cards, and gentle hints;
    - Stroop: a big word on a dark card and colour buttons with swatches.
  - **Scanning anchor:** a red "Start here" line appears on the side that was missed before.
  - **Feedback between rounds:** "Very good!" / "That's all right. Let's try again.", plus level up/down and Next.
  - **Finish:** right/total per game and the level now; a left/right note for you and your therapist when one side
    was missed more; saved / saved on this device.
  - **Hand pointing:** a small camera preview bottom right; a big cursor ring fills while holding.
- **Mirror therapy** (`#/cermin`, `screens/Mirror.tsx`):
  - **Setup:** how to practise (3 steps); hand moves (camera close) / arm moves (half body); affected side; placement
    tip; safety note.
  - **Live, fullscreen:**
    - the reflected picture with a soft seam;
    - "Set 1 of 2 · 3/8" and a pacer ring saying Raise/Lower;
    - beeps and voice cues;
    - a rest countdown;
    - mirror-line nudge buttons;
    - fps in the corner;
    - the "Your turn" badge in the own turn (mirror off), with a hint when the affected side is not seen.
  - **Result:** "With the beat n/N"; "Your left side's turn: x% of your right side"; mirror smoothness; "How did that
    feel?" (comfortable / a bit sore / painful → rest and tell the therapist); saved.
- **Watch, imagine, do** (`#/amati`, `screens/Observe.tsx`):
  - **Pick:** everyday arm movements (8, VR-AOT avatar) / hand movements (4, line figure); side to practise; sources
    note.
  - **Watch:** the example video, flipped like a mirror and looping, or a line figure; source and licence line;
    video ⇄ line drawing; "I have watched it".
  - **Imagine:** a guided script read aloud and a 12 s countdown; "I'm ready".
  - **Do, fullscreen camera:** the example in a corner; "Starting in 3", then "Do the movement · n"; Done.
  - **Result:** "Like the example x%" (very / fairly alike / still different), movement size %, tries; path drawing
    (dashed example, solid you); Try again / Watch again / Finish and save; "encouragement, not a grade".
- **Personal models, therapist** (Block 12B):
  - **Patient page card "Personal models (therapist-calibrated)"** (`screens/Personal.tsx`): per exercise and side,
    model version, labelled count, accuracy on the patient's own movements, "no score" rate, population blend weight,
    and a drift line ("recent movements differ from calibration, apparently for the better → recalibrate"). Buttons:
    Train/Retrain (≥ 4 labels), Calibration session, "Review movements (n)". Caution setting (normal / more careful).
    "Calibrate another exercise" picker.
  - **Calibration session** (`#/latihan?calibrate=1&patient=…`): the therapist's device runs the exercise for the
    patient; after each movement a big labelling bar "Movement n: how was it?" (Complete / Incomplete / Compensation /
    Skip). The end card shows "Model version v saved" with leave-one-out accuracy and the no-score rate, or a plain
    "not enough labels yet" / "not uploaded yet (offline)".
  - **Review movements** (`#/tinjau/:id`): unlabelled movements, least certain first; why the model judged it
    (uncertain / unfamiliar, nearest labelled movements, most influential features ↑↓); "Watch" opens a replay of that
    one movement (hand or arm landmarks); label buttons; "Retrain with n new labels".
  - **Patient exercise:** after each movement a neutral line from the personal model: "Like the movement practised with
    your therapist" / "Try again as practised…" / "Thank you. Your therapist will look at this movement." (no score
    when unsure). The result page says which model version scored it.
  - **Session page:** replay timeline marks each movement; arm exercises now have a replay too; score column shows
    "For review" when the model abstained.
- **Daily activities** (`#/sehari-hari`, `screens/Adl.tsx`): pick cup to the mouth / scooping from a bowl / moving an
  object; side; preparation (what to put on the table, where the camera goes); safety: "I am sitting on a stable chair"
  and "A companion is nearby" (required for the first 3 sessions) before Start. Fullscreen: "Looking for the cup…" with
  a countdown → found (ring on the object), or "Show where it is myself" (tap the picture, or "My hand is on the cup").
  Then a big phase line (Ready · Reach · Grasp · Carry · There! Hold · Bring it back and let go), the counter, and
  "Object position: found by the camera / shown by you". Result: reached the goal n of N, time per movement, carrying
  time; saved.
- **More tools** (Home card): communication board, weak hand, journal, weekly function test (shows "due"), phone as a
  sensor, muscle-sensor game, swallowing & walking.
  - **Communication board** (`#/papan`): big picture tiles (urgent ones outlined red), "last said" line with "Say it
    again", "Say a word" (voice), "Edit the board" (remove ×, add words + picture, show built-in pictures again).
  - **Use your weak hand** (`#/tangan-lemah`): today's score, tasks with "I did it" → which hand / how hard → Save;
    "Choose tasks"; reminders toggle (10:00, 15:00) and notification permission; previous days.
  - **Journal** (`#/jurnal`): three emoji scales (mood, tiredness, pain), a note, Save; banners for a lighter session
    or "it is all right to feel low"; recent entries. The family/therapist patient page shows the entries.
  - **Function tests** (`#/tes-fungsi`): due / last date; blocks or pegs; touch or camera (pinch); side; proxy warning.
    Board with timer and count; result; the therapist sees a weekly trend line.
  - **Phone as a sensor** (`#/sensor`): movement and side, how to attach, Start → "relax" → repetitions, angle now,
    largest range; plain message on devices without a motion sensor or when iOS permission is refused.
  - **Muscle-sensor game** (`#/otot`): source (simulator / USB / Bluetooth when supported), relax and tighten
    calibration, the balloon game with a green band and stars.
  - **Swallowing & walking** (`#/belajar`): "no automatic scoring" notice, tips and danger signs for each, the
    therapist's reminders. The therapist sets them on the patient page ("Reminders for the patient").
- **Coach** (Block 13):
  - **Home, Today:** each exercise shows today's dose ("2 × 8 repetisi · level 2"), a badge (Up / Lighter / Same / Start /
    Rest) and the reason in a sentence ("Naik ke 10 repetisi karena 3 hari berturut-turut 8 repetisi tercapai"). A rest
    day shows "Istirahat hari ini" and the reason instead of a Start button. Start passes the dose to the exercise.
  - **Home, Coach card:** today's encouraging line (offline: a built-in line), "AI" note when an LLM worded it, "Ask the
    coach".
  - **Ask the coach** (`#/tanya`): permanent red panel (sudden symptoms → "Call 119" button, BE-FAST link); question
    field, voice input, example questions; answer card with the in-app source links, the "sudden symptoms → 119" line
    and an AI note when applicable; emergencies show the answer in a red panel with the call button; medical questions
    say to ask the doctor or therapist.
  - **Patient page (family, therapist):** "This week's summary"; "Ask the coach" for this patient; therapist:
    "Practice adjustments (14 days)" with the reason and rule of each change. **Session page:** "Session digest".
  - **During exercise:** the voice coach speaks milestones (halfway, two left, last), varied praise, gentle lines after a
    partial attempt, a prompt after 20 s without movement; "lanjut / next" moves on.
- **Progress & roles** (Block 14):
  - **Patient Home:** "Keep it going" card (days in a row, total days, newest achievement) above the coach card.
  - **Progress** (`#/progres`, online with history): days in a row, total movements, days practised; "Movements per
    week" bar chart (summary sentence, values on bars, "Show as a table"); 35-day practice calendar (ticks, every day
    labelled); "First week and this week" per exercise (grouped bars); Achievements (earned with date, others with how
    to earn them; "rewards effort, not scores"); the therapist's notes (read-only). Offline: the device's own history as
    before.
  - **Patient list (family/therapist):** most urgent first, a triage line ("Needs attention: high pain", "Keep an eye:
    not practising lately", "On track").
  - **Patient page:** "Practice adherence" (this week's planned vs practised days, streak, calendar); "Trends by module"
    (cards with this week vs last week and a stacked weekly chart); "First week and this week" table (reps, ROM);
    therapist: "Therapist notes" (write and list), "Reports and exports" (make a 4-week PDF → download in ID or EN; CSV
    for sessions, repetitions, symptoms), "Notice rules" (days without practice, drop %, quiet hours; read-only for
    family).
  - **Settings:** "Notifications on this device" (on/off; unsupported/blocked explained); patients: "Notice rules".


Block 15 additions (safety, BE-FAST self-check, consent centre; ADR-0019):
- **Symptom check before movement practice** (`safety/SafetyUi.tsx`, route-level gate on `#/latihan`, `#/permainan`,
  `#/cermin`, `#/amati`, `#/sehari-hari`, `#/sensor`, `#/otot`): "Question n of 5", one question per screen, read-aloud
  button; yes/no as two big buttons; pain as six faces 0–10; fatigue as four faces. States: red flag → Emergency (stop
  mode); pain ≥ 7 → "Rest today" (+ "I still want a light session" with confirmation); tired → "A lighter session
  today" → Continue; closed for the day after a red flag ("A health worker has said I may practise today" with
  confirmation). Keys `sc.*`.
- **After practice** (exercise, games, mirror, daily activities): pain faces + "Did anything new come on?" → the red-flag
  list → Send; a red flag escalates. Keys `sc.*`.
- **Standing exercises** (sit-to-stand): four-item checklist and fall-prevention tips; Start opens when all are ticked
  (`stand.*`).
- **Camera stage**: Emergency button (top, strong-hand side) and the rest prompt every 15 minutes (rest 2 min /
  finish for today / continue a little; counting overlay) (`stage.emergency`, `rest.*`).
- **Emergency (final)** (`#/darurat`, `screens/Emergency.tsx`): 119 first, call family / add a family number; stop mode
  banner with the reported flags; BE-FAST signs with icon, tick and "listen", "read all"; onset time; "What to tell the
  119 operator" card with read-aloud and a large view; notify family (consent / queued offline / no consent); self-check
  link. Keys `sos.*`, `flag.*`.
- **BE-FAST self-check** (`#/cek-befast`, `screens/BeFast.tsx`): intro (don't check if signs are clear → 119), stage
  "Step n of 6" face (smile) then arms (raise, hold 10 s countdown) with "Skip this step"; questions when not measured
  or when an earlier weakness is known; speech (record, play, yes / not sure / no, "Cannot speak"); balance, eyes,
  headache; result either Emergency stop mode or "did not find a clear sign … cannot rule a stroke out" with 119 and an
  item list. Keys `bf.*`.
- **Consent centre** (`#/persetujuan`, `screens/Privacy.tsx`): consents with details and dates, withdraw confirmation;
  video and sound (never sent); who can see my data (remove access, cancel code, invite family/therapist); access
  history; consent history; rights, download, delete. Keys `pc.*`, `audit.*`.
- **Settings**: privacy summary + "Manage privacy and consent"; "Emergency details" form (family name and phone, address,
  blood thinner, notes) reachable from Emergency via `#/pengaturan?section=emergency`. Keys `emg2.*`.

Block 16 additions:
- **Error boundary card** (any screen that crashes): "This part cannot be shown yet" + Try again / Reload (failed
  download of a screen) + Go to home + Emergency; the shell and navigation stay. Keys `boundary.*`.
- **Storage full banner** (shell): "Storage is full · Practice results cannot be saved on this device yet…" + OK.
  Keys `storage.*`.
- Module screens now load on first use (a short "Loading…" the first time, offline from the precache afterwards).

Block 17 additions:
- **Presenter page** (`#/demo`, demo mode only): synthetic-data warning, "Use the sample camera" switch, seven steps
  (title, what to say, which account, ~seconds, Open). When demo mode is off: a plain "demo mode is off" page.
  Keys `demo.*`.
- **Top bar**: "DEMO · sample data" badge while demo mode is on (links to the presenter page).
- **Camera stage**: "Sample camera" badge while the sample camera is used.

Mirror therapy, clarity rework (after user feedback: "even healthy testers did not understand it"):
- **Setup:** weaker side first; an animated "What you do → What you see on screen" pair (healthy hand/arm moves, the
  weaker one as much as it can → both move, the weaker one is the reflection, flipped, with a dashed mirror line); a
  one-line caption; four numbered steps that name the side and the action word ("When you hear 'Open', move your left
  hand…"); "Listen to the explanation" reads them aloud. Static picture with reduced motion.
- **Live:**
  - a part banner ("Part 1 · With the mirror · set 1 of 2" / "Rest · continuing in 10 seconds" / "Part 2 · Without the
    mirror");
  - before tracking starts, a placement line;
  - a dashed mirror line;
  - **REAL** and **REFLECTION** labels on the two halves;
  - one big action word (OPEN / CLOSE, RAISE / LOWER…) with a time bar and "Move your left hand · Movement 3 of 8",
    the word also spoken at every half-beat;
  - mirror-line arrows with "The dashed line should be in the middle of your body".

  The abstract pulsing ring is gone, and the fps readout is hidden (kept for tests). Keys `mirror.demo.*`, `mirror.s*`,
  `mirror.part.*`, `mirror.label.*`.
