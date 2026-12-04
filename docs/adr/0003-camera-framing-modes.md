# ADR-0003: Two camera framing modes: upper-body and close-up (arm/hand on table)

- Status: accepted
- Date: 2026-12-04

## Context
The upper-limb exercise video dataset (491 clips) is filmed in portrait, close-up, showing only the forearm/hand on a table
(often with a real bottle). On these clips MediaPipe Pose detected a body in only 29–56% of frames, while the Hand Landmarker
detected a hand in ~100%. Elderly users will likely prop a phone near the table in exactly this way.

## Decision
Every exercise definition declares which framing modes it supports:
- **Upper-body mode** (seated, head to hips visible): pose landmarks for shoulder/elbow/trunk, compensation cues.
- **Close-up mode** (forearm + hand on table): hand landmarks plus visible arm segment; no trunk-compensation cues; hand
  openness, wrist extension, grasp/lift phases.
The framing assistant detects which mode is possible and guides the user ("tunjukkan bahu Anda" vs "letakkan tangan di meja").
Quality gating disables measures that the current framing cannot support instead of guessing.

## Consequences
Exercise schema gains `framing: ["upper_body" | "close_up"]`; scoring features differ per mode; tests cover both.
