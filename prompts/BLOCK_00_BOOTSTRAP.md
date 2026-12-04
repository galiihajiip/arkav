# BLOCK 00 — Bootstrap & orientation

You are the lead engineer and researcher for **REGAIN**, an AI-powered post-stroke rehabilitation super-app for
elderly Indonesians (face, hand, upper limb, speech, cognition, mirror therapy, BE-FAST safety, caregiver and
therapist views). We are a team of 4 students competing in Hackvidia, Arkavidia 11.0. You will work through
numbered blocks; this is the first.

The working directory currently holds ~38 downloaded GitHub repos, 4 datasets (folders `archive`, `archive-2`,
`archive-3`, `An upper limb stroke rehabilitation exercise video`), the competition guidebook PDF, a Scientific
Data paper PDF, and `REGAIN_setup_pack/` (this pack).

## Do
1. Read, in full: `REGAIN_setup_pack/README.md`, `CLAUDE.md`, `prompts/_REPORT_FORMAT.md`, and every file in
   `REGAIN_setup_pack/docs/`. Skim `docs/appendix/raw_repo_inventory.txt`.
2. Propose (and after my confirmation, execute) this reorganisation. It moves ~2 GB, so show me the exact plan first:
   - `references/repos/<repo-name>/` for every repo folder,
   - `references/datasets/{trsp,mused-i,dysarthria-torgo-kaggle,upper-limb-exercise-videos}/`,
   - `references/papers/` for the PDFs (guidebook + Sci Data paper),
   - `docs/` ← the pack's `docs/`; `prompts/` ← the pack's `prompts/`; root `CLAUDE.md` ← the pack's `CLAUDE.md`.
   Keep `REGAIN_setup_pack/` intact as a pristine copy until the end of Block 04.
3. `git init` (if not a repo), add a `.gitignore` that excludes `references/`, datasets, model weights, `.env*`
   (except `.env.example`), caches, build output, and OS files. Make the first commit with the docs only.
4. Create `docs/progress/`, `docs/adr/` (with an ADR template and ADR-0001 "Record architecture decisions"),
   `docs/audit/`, `docs/benchmark/`, `CREDITS.md`.
5. Check the toolchain on this machine (OS, CPU/GPU, RAM, Docker, Node, Python, ffmpeg, browsers) and record it in
   `docs/progress/ENVIRONMENT.md`. List anything missing with the install command, but do not install system
   software without asking.
6. Write `docs/progress/BLOCK_00.md` per the report format, including your **understanding of the product in your own
   words**, the top 10 risks you see (technical, competition-rule, clinical, licence, timeline), and questions for the team.

## Important context
- Team decisions: build the **full vision**; reuse code, models, datasets, and ideas from every reference repo (the
  owners gave permission; evidence goes in `docs/permissions/`). Read `docs/10_IDEATION_DECISIONS.md` for name,
  narrative, competitors, research gaps, and the differentiator. Create `docs/permissions/README.md` listing each repo
  with a "permission evidence" column for the team to fill.
- The Hacking Day rule (final product built during the 24-hour session) only matters if we reach the top 10; Block 17
  still produces a rebuild playbook as insurance.
- Preliminary submission deadline: 6 Dec 2026 23:59 WIB (lean canvas, proposal, video, originality letter). If useful
  material for those appears during your work, drop it into `docs/preliminary/`.

Follow `prompts/_REPORT_FORMAT.md`.
