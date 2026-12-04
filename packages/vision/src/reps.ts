/**
 * Repetition state machine over a normalised progress signal (0 = calibrated rest, 1 = calibrated target).
 * Hysteresis (enter/exit thresholds) prevents double counting from jitter near a threshold; dwell times require the
 * target and the return to be held briefly; tracking gaps longer than `gapMs` abort the current attempt instead of
 * inventing a repetition. Attempts that start but never reach the target are reported as "partial" (for encouragement
 * such as "almost there"), never as failures.
 */
export interface RepConfig {
  enter: number; // progress needed to reach the target (e.g. 0.8)
  exit: number; // progress to count as back at rest (e.g. 0.3)
  start: number; // progress that marks an attempt has begun (e.g. 0.2)
  dwellMs: number; // time progress must stay past a threshold
  gapMs: number; // tracking gap that aborts an attempt
}
export const DEFAULT_REP: RepConfig = { enter: 0.8, exit: 0.3, start: 0.2, dwellMs: 250, gapMs: 1000 };

export type RepEvent =
  | { type: "rep"; index: number; startMs: number; endMs: number; peak: number }
  | { type: "partial"; startMs: number; endMs: number; peak: number }
  | { type: "aborted"; reason: "tracking_gap"; atMs: number };

type State = "rest" | "rising" | "target" | "returning";

export class RepCounter {
  count = 0;
  partials = 0;
  private state: State = "rest";
  private since = 0;
  private attemptStart = 0;
  private peak = 0;
  private lastSeen = NaN;
  constructor(private cfg: RepConfig = DEFAULT_REP) {}

  get phase(): State { return this.state; }

  /** Feed one sample; returns an event when a repetition, partial attempt, or abort completes. */
  push(progress: number, tMs: number): RepEvent | null {
    if (!Number.isFinite(progress)) {
      if (this.state !== "rest" && Number.isFinite(this.lastSeen) && tMs - this.lastSeen > this.cfg.gapMs) {
        this.state = "rest";
        return { type: "aborted", reason: "tracking_gap", atMs: tMs };
      }
      return null;
    }
    this.lastSeen = tMs;
    const { enter, exit, start, dwellMs } = this.cfg;
    switch (this.state) {
      case "rest":
        if (progress >= start) { this.state = "rising"; this.attemptStart = tMs; this.peak = progress; this.since = NaN; }
        return null;
      case "rising":
        this.peak = Math.max(this.peak, progress);
        if (progress >= enter) {
          if (!Number.isFinite(this.since)) this.since = tMs;
          if (tMs - this.since >= dwellMs) { this.state = "target"; this.since = NaN; }
        } else {
          this.since = NaN;
          if (progress < start) {
            this.state = "rest";
            this.partials++;
            return { type: "partial", startMs: this.attemptStart, endMs: tMs, peak: this.peak };
          }
        }
        return null;
      case "target":
        this.peak = Math.max(this.peak, progress);
        if (progress <= exit) { this.state = "returning"; this.since = tMs; }
        return null;
      case "returning":
        if (progress > exit) { this.state = "target"; return null; }
        if (tMs - this.since >= dwellMs) {
          this.state = "rest";
          this.count++;
          return { type: "rep", index: this.count, startMs: this.attemptStart, endMs: tMs, peak: this.peak };
        }
        return null;
    }
  }
}
