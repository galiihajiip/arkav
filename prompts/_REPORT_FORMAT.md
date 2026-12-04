# Shared conventions for every block (Claude Code: apply these to each block)

## Before starting a block
- Re-read `CLAUDE.md`, the block, and the docs it lists. Check `docs/progress/` for earlier block reports.
- If the block is large, propose a short plan first (milestones + verification), then execute.

## While working
- Latitude: the block states goals and quality bars. Research current best practice (web search, official docs,
  changelogs; prefer primary sources, note dates and versions). Choose the best option you can justify. Record
  non-trivial decisions in `docs/adr/`.
- Keep `main` runnable. Small commits with conventional messages. Do not push or merge unless the user asks.
- Never edit `references/` in place. Reuse code from it freely (owner permission obtained) and credit sources in
  `CREDITS.md`; flag third-party dataset/model terms in `docs/audit/LICENSES.md`.
- Write tests alongside code. Prefer real data from `references/datasets/` over mocks where feasible.

## Finishing a block: write `docs/progress/BLOCK_XX.md`
```
# Block XX — <name>
## Outcome (2–4 sentences)
## What was built / changed (paths)
## Decisions (link ADRs)
## Verification (commands run + actual results; failures included verbatim)
## Known issues / risks / skipped items (and why)
## Next steps & what the team needs to decide
```
Then summarise the same in chat, briefly. State plainly what passed, failed, or was skipped.
