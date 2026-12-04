# LOOP — Continue / verify (paste when a session was interrupted or context was reset)

Re-orient before acting:
1. Read `CLAUDE.md`, `prompts/_REPORT_FORMAT.md`, the latest files in `docs/progress/`, recent ADRs, and `git log -20`.
2. Identify the block in progress and what remains (compare the block prompt's deliverables and acceptance criteria with
   the repository's actual state; trust the code and tests over earlier notes).
3. Run `make test` (and `make up` health) to learn the real current state. Fix anything broken on `main` first.
4. Continue the block. Keep commits small. When done, write or update `docs/progress/BLOCK_XX.md` and report:
   what passed, what failed, what was skipped, and what the team must decide.
