/**
 * M7 voice coach: scripted, localised lines timed to the repetition phases (start, each good repetition, halfway,
 * two left, last one, a partial attempt, a long pause, finished). Variants rotate without repeating the previous one,
 * so the encouragement does not sound like a loop. Pure: the screen decides when to speak (via the TTS abstraction).
 */
export type CoachEvent = "start" | "good" | "halfway" | "two_left" | "last" | "partial" | "idle" | "done";
export const VARIANTS: Record<CoachEvent, number> = { start: 2, good: 6, halfway: 2, two_left: 2, last: 2, partial: 4, idle: 2, done: 3 };

/** Which line follows a completed repetition: milestones first, otherwise rotating praise. */
export function eventForRep(done: number, target: number): CoachEvent {
  const left = target - done;
  if (left === 1) return "last";
  if (left === 2 && target >= 6) return "two_left";
  if (target >= 6 && done === Math.ceil(target / 2)) return "halfway";
  return "good";
}

export class LinePicker {
  private last: Partial<Record<CoachEvent, number>> = {};
  constructor(private seed = 1) {}
  /** i18n key of the next variant for this event (never the same variant twice in a row). */
  next(ev: CoachEvent): `vc.${CoachEvent}.${number}` {
    const n = VARIANTS[ev];
    this.seed = (this.seed * 16807) % 2147483647;
    let i = this.seed % n;
    if (n > 1 && i === this.last[ev]) i = (i + 1) % n;
    this.last[ev] = i;
    return `vc.${ev}.${i}`;
  }
}

/** A gentle prompt when nothing has happened for a while (not more often than every `everyMs`). */
export class IdleWatch {
  private lastActivity = NaN;
  private lastPrompt = -Infinity;
  constructor(private afterMs = 20_000, private everyMs = 30_000) {}
  activity(t: number) { this.lastActivity = t; }
  check(t: number): boolean {
    if (!Number.isFinite(this.lastActivity)) { this.lastActivity = t; return false; }
    if (t - this.lastActivity >= this.afterMs && t - this.lastPrompt >= this.everyMs) { this.lastPrompt = t; return true; }
    return false;
  }
}
