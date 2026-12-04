# Block 00 — Bootstrap & orientation

## Outcome
The workspace is reorganised into a clean monorepo root: 35 reference repos, 4 datasets and 2 papers moved under
`references/` (git-ignored); the setup pack's `CLAUDE.md`, `docs/` and `prompts/` copied to the root; git initialised
with ADR scaffolding, credits and a permissions register. The toolchain is almost complete, but **disk space (26 GB free)
and missing ffmpeg** must be fixed before Blocks 02–03.

## What was built / changed
- `references/repos/` (35 repos), `references/datasets/{trsp, mused-i, dysarthria-torgo-kaggle, upper-limb-exercise-videos}`,
  `references/papers/` (guidebook, Sci Data 2026 VR-AOT paper). Moved with `mv`, contents unchanged.
- Root: `CLAUDE.md`, `CREDITS.md`, `.gitignore`, `docs/` (pack docs + `adr/`, `progress/`, `audit/`, `benchmark/`,
  `preliminary/`, `research/`, `permissions/`), `prompts/`.
- `docs/adr/0000-template.md`, `docs/adr/0001-record-architecture-decisions.md`.
- `docs/permissions/README.md`: one row per repo for permission evidence (team to fill).
- `docs/progress/ENVIRONMENT.md`.
- `REGAIN_setup_pack/` and its zip kept untouched as a pristine copy (git-ignored) until Block 04.

## Product understanding (own words)
REGAIN is a home rehabilitation companion for Indonesian stroke survivors, most of them elderly. A therapist sets a
programme; at home the patient practises in front of an ordinary phone or laptop camera and microphone. On-device AI
watches hand, arm, posture and face movements and listens to speech, counts and scores repetitions, and gives immediate
spoken corrections in Bahasa Indonesia or English. Its central bet is that a **small per-patient model calibrated by the
therapist** (and abstaining when unsure) judges movement quality better than one-size-fits-all thresholds, and that
training toward **meaningful daily activities** (cup, spoon, saying "aku sayang kamu") keeps patients motivated. Family
members see progress and alerts; therapists review objective data remotely; BE-FAST safety and privacy-by-default wrap
everything. The UI must work for someone with presbyopia, tremor, one usable hand and low digital literacy.

## Top 10 risks
1. **Disk space** (26 GB free): model weights, Docker images and benchmark caches can exhaust it mid-run.
2. **Preliminary deadline 6 Dec 2026 23:59 WIB** (2 days): code will not be the bottleneck; lean canvas, proposal,
   wireframes, video and originality letter are. Blocks 01/03 should feed `docs/preliminary/` early.
3. **Speech in Indonesian**: no Indonesian dysarthric/aphasic dataset; ASR may mis-hear or "auto-correct" slurred speech,
   so target-phrase scores may be unreliable. Needs BM-PHRASE-1 plus honest UI framing.
4. **Personal-model differentiator may not beat thresholds** (prior work showed brief calibration did not rescue
   compensation detection). BM-PERS-1 must be run early; the pitch must survive either result.
5. **Finger tracking accuracy** with stiff/flexed hands and occlusion; MediaPipe errors are larger at middle joints.
6. **iOS Safari constraints**: fullscreen API, camera in standalone PWAs, WebGPU availability, wake lock.
7. **Clinical validation gap**: no physiotherapist / caregiver interviews yet; judges will probe it.
8. **Competition rules**: originality letter vs heavy reuse (mitigate with a transparent "built on / our contribution"
   section); Hacking Day "build during the session" rule if the team reaches the final.
9. **Third-party data terms** (TORGO, AFLFP, YFP, REHAB24-6, Kaggle mirrors) differ from repo-owner permission;
   unclear provenance of the upper-limb exercise video dataset and the ~3.7k face images inside Facial-Stroke-Recognition.
10. **Scope breadth** (13 modules): integration and "zero error" demo quality compete with feature count; needs strict
    end-to-end-first sequencing and a P0 demo path.

## Verification
- `ls references/repos | wc -l` → 35; datasets and papers listed under `references/`.
- `git status` shows only docs, prompts, `CLAUDE.md`, `CREDITS.md`, `.gitignore` as new files (references excluded).
- Toolchain checks recorded in `ENVIRONMENT.md`.

## Known issues / skipped
- Did not install ffmpeg or Python 3.12, and did not prune Docker: these touch system state or other projects; listed
  for the team in `ENVIRONMENT.md`.
- Permission evidence not yet collected (`docs/permissions/README.md` is empty).

## Next steps & team decisions
- Team: run the three commands in `ENVIRONMENT.md` (ffmpeg, Python 3.12, free disk space), fill in the permissions register.
- Decide team name (needed for file names `<Nama Tim>_Proposal.pdf` etc.) and roles A–D (`docs/07_TEAM_WORKFLOW.md`).
- Next: **Block 01 (research)**, then Block 02 (repo audit). Given the deadline, Block 01 should prioritise
  `docs/preliminary/PROBLEM_FACTS.md` and the competitor table.
