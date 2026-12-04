# ADR-0004: Compensation feedback is coaching, quality scoring is personalised (M11)

- Status: accepted (to be revisited with BM-PERS-1 final numbers)
- Date: 2026-12-04

## Context
- TRSP rerun (Block 02): on unseen stroke patients, best any-compensation AUC ≈ 0.70 (ST-GCN / dual-stream), rules 0.62,
  brief per-patient threshold calibration 0.57.
- Frontiers Med 2025: webcam keypoint models ≈ 50% across people vs > 90% within person.
- Block 03 preliminary (exercise videos, partial data): complete-vs-incomplete AUC, rule 0.49–0.60, population model
  0.81–0.88, **personal model 0.94–0.98** (leave-one-clip-out within subject).

## Decision
1. Compensation detection is presented as gentle, optional coaching cues, never as a score or failure.
2. Movement-quality scoring uses a **population model blended with a per-patient model** trained from therapist-labelled
   reps (calibration session), with **abstention** when confidence is low.
3. Rules remain only for safety limits and simple counting (reps/ROM).

## Caveats to test
Personal models may exploit session/background differences if complete and incomplete reps were recorded in separate
sessions; validate with interleaved recordings from our own volunteers.
