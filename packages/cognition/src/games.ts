/**
 * Cognition games (M5): definitions, per-level parameters and versions. Snapshot-tested
 * (test/fixtures/cognition_games.snapshot.json) and mirrored into the API catalog by apps/api/scripts/build_catalog.py;
 * a changed definition needs a new `version` (pattern, search and daily start at 2: their planned v1 entries stay as history).
 *
 * Mechanics are ported from freefocusgames (visual search, Schulte-style grids, Stroop, sequence/digit span, reaction
 * time) and CogniCare (pattern memory, find-the-colour, everyday-task steps), both used with owner permission, and
 * reshaped for older stroke survivors: huge targets, no time limit at any level (reaction time is recorded, never
 * shown as pressure), voice-read instructions, and left/right logging for visual neglect.
 */
export type GameId = "cog_pattern_memory" | "cog_visual_search" | "cog_sequence_memory" | "cog_daily_sequence" | "cog_stroop";

export interface PatternLevel { cols: number; rows: number; lit: number; showMs: number }
export interface SearchLevel { cols: number; rows: number; targets: number; similar: boolean }
export interface SequenceLevel { span: number; choices: number; showMs: number }
export interface DailyLevel { steps: number; distractors: number }
export interface StroopLevel { colours: number; incongruent: number; trials: number }

interface Base<L> {
  id: GameId;
  version: number;
  /** Rounds in one session (a Stroop round is a block of trials). */
  rounds: number;
  /** Optional games are offered from the menu but not in the default mixed session. */
  optional: boolean;
  levels: L[];
  /** Feature names written per round (rep) in the synced attempt. */
  metrics: string[];
}
export type GameDef =
  | (Base<PatternLevel> & { id: "cog_pattern_memory" })
  | (Base<SearchLevel> & { id: "cog_visual_search" })
  | (Base<SequenceLevel> & { id: "cog_sequence_memory" })
  | (Base<DailyLevel> & { id: "cog_daily_sequence" })
  | (Base<StroopLevel> & { id: "cog_stroop" });

const SIDE_METRICS = ["left_targets", "right_targets", "left_misses", "right_misses"];

export const GAMES = {
  cog_pattern_memory: {
    id: "cog_pattern_memory", version: 2, rounds: 6, optional: false,
    levels: [
      { cols: 3, rows: 3, lit: 2, showMs: 3000 },
      { cols: 4, rows: 3, lit: 3, showMs: 3000 },
      { cols: 4, rows: 4, lit: 4, showMs: 3500 },
      { cols: 5, rows: 4, lit: 5, showMs: 3500 },
      { cols: 6, rows: 4, lit: 6, showMs: 4000 },
    ],
    metrics: ["level", "pass", "hits", "false_taps", "misses", "rt_ms", ...SIDE_METRICS],
  },
  cog_visual_search: {
    id: "cog_visual_search", version: 2, rounds: 4, optional: false,
    levels: [
      { cols: 4, rows: 3, targets: 4, similar: false },
      { cols: 5, rows: 4, targets: 4, similar: false },
      { cols: 6, rows: 4, targets: 6, similar: true },
      { cols: 6, rows: 5, targets: 6, similar: true },
      { cols: 8, rows: 5, targets: 8, similar: true },
    ],
    metrics: ["level", "pass", "hits", "false_taps", "misses", "rt_ms", "first_x", ...SIDE_METRICS],
  },
  cog_sequence_memory: {
    id: "cog_sequence_memory", version: 1, rounds: 6, optional: false,
    levels: [
      { span: 2, choices: 4, showMs: 1500 },
      { span: 3, choices: 6, showMs: 1500 },
      { span: 4, choices: 6, showMs: 1300 },
      { span: 5, choices: 8, showMs: 1200 },
      { span: 6, choices: 9, showMs: 1100 },
    ],
    metrics: ["level", "pass", "span", "in_order", "errors", "rt_ms"],
  },
  cog_daily_sequence: {
    id: "cog_daily_sequence", version: 2, rounds: 3, optional: false,
    levels: [
      { steps: 3, distractors: 0 },
      { steps: 4, distractors: 0 },
      { steps: 5, distractors: 0 },
      { steps: 5, distractors: 1 },
      { steps: 6, distractors: 2 },
    ],
    metrics: ["level", "pass", "steps", "errors", "distractor_taps", "rt_ms"],
  },
  cog_stroop: {
    id: "cog_stroop", version: 1, rounds: 2, optional: true,
    levels: [
      { colours: 3, incongruent: 0.25, trials: 8 },
      { colours: 3, incongruent: 0.4, trials: 10 },
      { colours: 4, incongruent: 0.5, trials: 10 },
      { colours: 4, incongruent: 0.6, trials: 12 },
      { colours: 4, incongruent: 0.7, trials: 12 },
    ],
    metrics: ["level", "pass", "accuracy", "rt_ms", "rt_congruent_ms", "rt_incongruent_ms", "interference_ms"],
  },
} as const satisfies { [K in GameId]: GameDef & { id: K } };

export const GAME_IDS = Object.keys(GAMES) as GameId[];
/** Default mixed session: the four core games, short. */
export const SESSION_GAMES: GameId[] = ["cog_pattern_memory", "cog_visual_search", "cog_sequence_memory", "cog_daily_sequence"];
export const levelOf = <G extends GameId>(g: G, level: number) =>
  GAMES[g].levels[Math.min(GAMES[g].levels.length, Math.max(1, level)) - 1] as (typeof GAMES)[G]["levels"][number];
