/**
 * Adaptive difficulty: a gentle 2-up / 2-down staircase over levels 1..max. Two passed rounds in a row move up one level,
 * two failed rounds in a row move down one level; the streak resets after every change. Two-down (rather than the
 * classic 1-down) keeps a single slip from feeling like a punishment for an older, easily discouraged player.
 */
export interface StairState { level: number; streak: number; history: { level: number; pass: boolean }[] }

export const MAX_LEVEL = 5;

export function startStair(level = 1, max = MAX_LEVEL): StairState {
  return { level: Math.min(max, Math.max(1, Math.round(level) || 1)), streak: 0, history: [] };
}

export function stepStair(s: StairState, pass: boolean, max = MAX_LEVEL): StairState {
  const history = [...s.history, { level: s.level, pass }];
  // streak > 0 counts passes, < 0 counts fails.
  const streak = pass ? (s.streak > 0 ? s.streak + 1 : 1) : (s.streak < 0 ? s.streak - 1 : -1);
  if (streak >= 2 && s.level < max) return { level: s.level + 1, streak: 0, history };
  if (streak <= -2 && s.level > 1) return { level: s.level - 1, streak: 0, history };
  return { level: s.level, streak, history };
}

