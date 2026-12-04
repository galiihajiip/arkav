# ADR-0001: Record architecture decisions

- Status: accepted
- Date: 2026-12-04
- Deciders: team + Claude Code

## Context
REGAIN is built by 4 people plus Claude Code across many blocks. Implementation choices (models, frameworks,
infrastructure) are deliberately left open in the setup pack and must be made from evidence. Without a record,
decisions get re-litigated and judges' "why did you choose X?" questions are hard to answer.

## Decision
Every non-trivial technical decision is recorded as an ADR in `docs/adr/NNNN-kebab-title.md` using
`0000-template.md`. ADRs cite evidence (benchmarks in `docs/benchmark/`, sources with dates). Superseded ADRs are
kept and marked.

## Consequences
Slight overhead per decision; in return, a traceable rationale usable directly in the proposal, pitch Q&A, and the
Hacking Day rebuild playbook.
