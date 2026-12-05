/**
 * Cognition (M5): five short games with huge targets and no time limit — pattern memory, finding pictures (visual
 * search), sequence memory, daily-task order, and an optional Stroop at the harder end. Engines are in
 * packages/cognition (seeded, unit-tested). Difficulty adapts per game (2 up / 2 down) and is remembered on the device.
 * Misses are logged per side of the board; when one side is missed clearly more often, the next boards show a coloured
 * edge line to start scanning from (the anchor), and the therapist sees the numbers. Never presented as a diagnosis.
 * Optional: select by pointing with the hand (camera), so the game doubles as arm practice.
 */
import {
  canPlace, dailyRound, DAILY_TASKS, GAMES, INKS, levelOf, patternRound, pictureByKey, rng, scoreDaily, scorePattern,
  scoreSearch, scoreSequence, scoreStroop, searchRound, sequenceRound, SESSION_GAMES, sideSummary, startStair, stepStair,
  shuffle, stroopBlock, type DailyRound, type GameId, type PatternRound, type Rng, type SearchRound, type SequenceRound,
  type SideRound, type StairState, type StroopTrial, type Tap,
} from "@regain/cognition";
import { Brain, Play, Undo2, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth, useT } from "../app/context";
import { useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { Banner, Button, Card, Page, Stat, Toggle } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { HandPointer } from "../vision/HandPointer";

const LEVEL_KEY = "regain.cog.levels";
const ANCHOR_KEY = "regain.cog.anchor";
const CELL_MIN = 64; // px per grid column incl. gap (targets stay ≥ 56 px)

type Features = Record<string, number>;
interface GameLog { game: GameId; levelStart: number; levelEnd?: number; reps: { features: Features; startedMs: number; endedMs: number }[]; startedAt: Date }

const loadLevels = (): Partial<Record<GameId, number>> => { try { return JSON.parse(localStorage.getItem(LEVEL_KEY) ?? "{}"); } catch { return {}; } };
const now = () => performance.now();

export function CognitionScreen() {
  const { t, lang } = useT();
  const { user, consents } = useAuth();
  const q = useRoute().query;
  const seed = Number(q.get("seed")) || (Date.now() % 1_000_000);
  const r = useRef<Rng>(rng(seed));
  const [plan, setPlan] = useState<GameId[] | null>(null);
  const [gi, setGi] = useState(0);
  const [stair, setStair] = useState<StairState>(startStair(1));
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<"intro" | "play" | "feedback" | "done">("intro");
  const [feedback, setFeedback] = useState<{ pass: boolean; change: "up" | "down" | null } | null>(null);
  const [logs, setLogs] = useState<GameLog[]>([]);
  const [pointer, setPointer] = useState(q.get("pointer") === "hand");
  const [pointerState, setPointerState] = useState<{ s: string; msg?: string }>({ s: "off" });
  const [anchor, setAnchor] = useState<"left" | "right" | null>(() => (localStorage.getItem(ANCHOR_KEY) as "left" | "right" | null) ?? null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const started = useRef(new Date());
  const roundStart = useRef(0);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const game = plan?.[gi];
  // Deep link from today's plan: #/otak?game=cog_visual_search
  useEffect(() => {
    const g = q.get("game") as GameId | null;
    if (g && g in GAMES && !plan) begin([g]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  const maxCols = () => Math.max(3, Math.floor((boardRef.current?.clientWidth ?? Math.min(innerWidth - 32, 960)) / CELL_MIN));

  // A new round's content (seeded). Kept in state so re-renders do not regenerate it.
  const [content, setContent] = useState<
    | { kind: "cog_pattern_memory"; round: PatternRound } | { kind: "cog_visual_search"; round: SearchRound } | { kind: "cog_sequence_memory"; round: SequenceRound }
    | { kind: "cog_daily_sequence"; round: DailyRound } | { kind: "cog_stroop"; trials: StroopTrial[] } | null>(null);
  const taskOrder = useMemo(() => shuffle(r.current, DAILY_TASKS.map((d) => d.id)), []);
  const onPointerStatus = useCallbackStable((s: "starting" | "live" | "error", msg?: string) => setPointerState({ s, msg }));

  function newContent(g: GameId, level: number, n: number) {
    const R = r.current;
    if (g === "cog_pattern_memory") return { kind: g, round: patternRound(R, level, n, maxCols()) } as const;
    if (g === "cog_visual_search") return { kind: g, round: searchRound(R, level, n, maxCols()) } as const;
    if (g === "cog_sequence_memory") return { kind: g, round: sequenceRound(R, level) } as const;
    if (g === "cog_daily_sequence") return { kind: g, round: dailyRound(R, level, n, taskOrder) } as const;
    return { kind: g, trials: stroopBlock(R, level) } as const;
  }

  function startGame(list: GameId[], i: number) {
    const g = list[i]!;
    const level = loadLevels()[g] ?? 1;
    setStair(startStair(level));
    setRound(0);
    setLogs((l) => [...l, { game: g, levelStart: level, reps: [], startedAt: new Date() }]);
    setContent(null);
    setPhase("intro");
    say(t(`cog.${g}.how` as never));
  }

  function begin(list: GameId[]) {
    started.current = new Date();
    setLogs([]); setSaved(null); setPlan(list); setGi(0);
    startGame(list, 0);
  }

  function play() {
    if (!game) return;
    setContent(newContent(game, stair.level, round));
    roundStart.current = now();
    setPhase("play");
  }

  function roundDone(features: Features) {
    if (!game) return;
    const pass = features.pass === 1;
    const next = stepStair(stair, pass);
    const rep = { features, startedMs: Math.round(roundStart.current), endedMs: Math.round(now()) };
    // Immutable update (StrictMode runs updaters twice).
    setLogs((l) => l.map((g, i) => (i === l.length - 1 ? { ...g, reps: [...g.reps, rep] } : g)));
    const change = next.level > stair.level ? "up" : next.level < stair.level ? "down" : null;
    setStair(next);
    setFeedback({ pass, change });
    setPhase("feedback");
    say(pass ? t("cog.fb.pass") : t("cog.fb.fail"));
  }

  function afterFeedback() {
    if (!game || !plan) return;
    const n = round + 1;
    if (n < GAMES[game].rounds) {
      setRound(n);
      setContent(newContent(game, stair.level, n));
      roundStart.current = now();
      setPhase("play");
      return;
    }
    // Game finished: remember the level reached for next time.
    localStorage.setItem(LEVEL_KEY, JSON.stringify({ ...loadLevels(), [game]: stair.level }));
    const updated = logs.map((g, i) => (i === logs.length - 1 ? { ...g, levelEnd: stair.level } : g));
    setLogs(updated);
    if (gi + 1 < plan.length) { setGi(gi + 1); startGame(plan, gi + 1); return; }
    void finish(updated);
  }

  async function finish(all: GameLog[]) {
    setPhase("done");
    // Neglect-aware anchor: from the side summary of the board games in this session.
    const sides = all.filter((g) => g.game === "cog_pattern_memory" || g.game === "cog_visual_search").flatMap((g) => g.reps.map((x) => x.features as unknown as SideRound));
    const ss = sideSummary(sides);
    if (ss.side) { localStorage.setItem(ANCHOR_KEY, ss.side); setAnchor(ss.side); }
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const endedAt = new Date(), sessionId = crypto.randomUUID();
    const reps = all.reduce((s, g) => s + g.reps.filter((x) => x.features.pass === 1).length, 0);
    const total = all.reduce((s, g) => s + g.reps.length, 0);
    await addHistory({ id: sessionId, startedAt: started.current.toISOString(), endedAt: endedAt.toISOString(), exercise: "cognition", side: "none",
      reps, partials: total - reps, target: total, synced: canSync ? "queued" : "local_only" }).catch(() => undefined);
    if (canSync && user) {
      await enqueue(user.id, { sessions: [{ id: sessionId, started_at: started.current.toISOString(), ended_at: endedAt.toISOString(), client_updated_at: endedAt.toISOString(),
        device: {}, model_versions: { cognition: "1", ...(pointer ? { tasks_vision: "1.3.0" } : {}) },
        attempts: all.filter((g) => g.reps.length).map((g) => {
          const s0 = g.reps[0]!.startedMs;
          const side = g.game === "cog_pattern_memory" || g.game === "cog_visual_search" ? sideSummary(g.reps.map((x) => x.features as unknown as SideRound)) : null;
          return {
            id: crypto.randomUUID(), exercise_slug: g.game, exercise_version: GAMES[g.game].version, side: "none" as const,
            framing: pointer ? "close_up" as const : null, started_at: g.startedAt.toISOString(), ended_at: endedAt.toISOString(),
            reps_completed: g.reps.filter((x) => x.features.pass === 1).length, reps_partial: g.reps.filter((x) => x.features.pass !== 1).length,
            summary: {
              level_start: g.levelStart, level_end: g.levelEnd ?? g.reps[g.reps.length - 1]!.features.level!, input: pointer ? "hand" : "touch", lang, anchor: anchor ?? "none",
              ...(side ? { left_miss_rate: side.left_miss_rate, right_miss_rate: side.right_miss_rate, side_flag: side.side ?? "none" } : {}),
            },
            reps: g.reps.map((x, i) => ({
              id: crypto.randomUUID(), idx: i, outcome: x.features.pass === 1 ? "rep" as const : "partial" as const,
              started_ms: Math.max(0, x.startedMs - s0), ended_ms: Math.max(0, x.endedMs - s0),
              features: Object.fromEntries(Object.entries(x.features).filter(([, v]) => Number.isFinite(v))),
            })),
          };
        }) }] }, sessionId).catch(() => undefined);
    }
    setSaved(canSync);
    say(t("cog.doneTitle"));
  }

  // ----- Menu -----
  if (!plan) {
    return (
      <Page title={t("cog.title")} lead={t("cog.lead")}
        primary={<Button variant="primary" block icon={Brain} onClick={() => begin(SESSION_GAMES)}>{t("cog.startSession")}</Button>}>
        <Card title={t("cog.sessionTitle")}><p>{t("cog.sessionBody")}</p></Card>
        <Card title={t("cog.oneGame")}>
          <ul className="task-list">
            {(Object.keys(GAMES) as GameId[]).map((id) => (
              <li key={id}><Button block onClick={() => begin([id])}>{t(`cog.${id}.title` as never)}{GAMES[id].optional ? ` · ${t("cog.harder")}` : ""}</Button></li>
            ))}
          </ul>
        </Card>
        <Card title={t("cog.pointer.title")}>
          <Toggle label={t("cog.pointer.toggle")} description={t("cog.pointer.body")} checked={pointer} onChange={setPointer} />
        </Card>
        <Banner tone="info">{t("cog.notDiagnosis")}</Banner>
      </Page>
    );
  }

  // ----- Session finished -----
  if (phase === "done") {
    const ss = sideSummary(logs.filter((g) => g.game === "cog_pattern_memory" || g.game === "cog_visual_search").flatMap((g) => g.reps.map((x) => x.features as unknown as SideRound)));
    return (
      <Page title={t("cog.doneTitle")} lead={t("cog.doneLead")}
        primary={<Button variant="primary" block icon={Play} onClick={() => { setPlan(null); }}>{t("cog.again")}</Button>}>
        <Card>
          <div className="stats">
            {logs.map((g) => {
              const ok = g.reps.filter((x) => x.features.pass === 1).length;
              return <Stat key={g.game} label={t(`cog.${g.game}.title` as never)} value={`${ok}/${g.reps.length}`}
                hint={t("cog.levelNow", { level: g.levelEnd ?? g.levelStart })} />;
            })}
          </div>
        </Card>
        {ss.side && <Banner tone="info" title={t("cog.side.title")}>{t(ss.side === "left" ? "cog.side.left" : "cog.side.right")}</Banner>}
        {saved === true && <p className="muted">{t("cog.saved")}</p>}
        {saved === false && <p className="muted">{t("cog.savedLocal")}</p>}
      </Page>
    );
  }

  const L = game ? levelOf(game, stair.level) : null;
  return (
    <div className="cog" data-testid="cog" data-game={game} data-level={stair.level}>
      <header className="cog-head">
        <p className="cog-step">{t("cog.step", { n: gi + 1, total: plan.length })} · {t("cog.round", { n: round + 1, total: game ? GAMES[game].rounds : 0 })} · {t("cog.level", { level: stair.level })}</p>
        <h1 tabIndex={-1}>{t(`cog.${game}.title` as never)}</h1>
        <div className="cog-head-actions">
          <Button icon={Volume2} onClick={() => say(t(`cog.${game}.how` as never))}>{t("cog.listen")}</Button>
          <Button onClick={() => { tts.cancel(); setPlan(null); }}>{t("cog.stop")}</Button>
        </div>
      </header>
      {pointer && (
        <>
          <HandPointer onStatus={onPointerStatus} />
          {pointerState.s === "error" && <Banner tone="warning">{pointerState.msg} {t("cog.pointer.fallback")}</Banner>}
        </>
      )}
      <div className="cog-board" ref={boardRef}>
        {phase === "intro" && (
          <div className="cog-intro">
            <p className="cog-big">{t(`cog.${game}.how` as never)}</p>
            {L && game === "cog_stroop" && <p className="muted">{t("cog.cog_stroop.note")}</p>}
            <Button variant="primary" icon={Play} onClick={play}>{t("cog.go")}</Button>
          </div>
        )}
        {phase === "play" && content?.kind === "cog_pattern_memory" && <PatternBoard key={round} round={content.round} anchor={anchor} onDone={(taps) => roundDone(scorePattern(content.round, taps, roundStart.current + content.round.showMs, stair.level))} />}
        {phase === "play" && content?.kind === "cog_visual_search" && <SearchBoard key={round} round={content.round} anchor={anchor} onDone={(taps) => roundDone(scoreSearch(content.round, taps, roundStart.current, stair.level))} />}
        {phase === "play" && content?.kind === "cog_sequence_memory" && <SequenceBoard key={round} round={content.round} onDone={(taps, t0) => roundDone(scoreSequence(content.round, taps, t0, stair.level))} />}
        {phase === "play" && content?.kind === "cog_daily_sequence" && <DailyBoard key={round} round={content.round} onDone={(taps) => roundDone(scoreDaily(content.round, taps, roundStart.current, stair.level))} />}
        {phase === "play" && content?.kind === "cog_stroop" && <StroopBoard key={round} trials={content.trials} colours={levelOf("cog_stroop", stair.level).colours} onDone={(answers) => roundDone(scoreStroop(content.trials, answers, stair.level))} />}
        {phase === "feedback" && feedback && (
          <div className="cog-intro" role="status" data-testid="cog-feedback" data-pass={feedback.pass ? 1 : 0}>
            <p className="cog-big">{feedback.pass ? t("cog.fb.pass") : t("cog.fb.fail")}</p>
            {feedback.change && <p>{t(feedback.change === "up" ? "cog.fb.up" : "cog.fb.down", { level: stair.level })}</p>}
            <Button variant="primary" onClick={afterFeedback}>{t("common.next")}</Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A callback that keeps its identity (for effects in children) but always calls the latest function. */
function useCallbackStable<A extends unknown[]>(fn: (...a: A) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...a: A) => ref.current(...a), []);
}

// ------------------------------------------------------------------------------------------------- boards

function Anchor({ side }: { side: "left" | "right" | null }) {
  const { t } = useT();
  if (!side) return null;
  return <div className={`cog-anchor ${side}`} aria-hidden="true"><span>{t("cog.anchor")}</span></div>;
}

function PatternBoard({ round, anchor, onDone }: { round: PatternRound; anchor: "left" | "right" | null; onDone: (taps: Tap[]) => void }) {
  const { t, lang } = useT();
  const [showing, setShowing] = useState(true);
  const [taps, setTaps] = useState<Tap[]>([]);
  useEffect(() => {
    const id = setTimeout(() => { setShowing(false); tts.speak(t("cog.cog_pattern_memory.now"), lang); }, round.showMs);
    return () => clearTimeout(id);
  }, [round, t, lang]);
  const lit = new Set(round.lit);
  const hits = new Set(taps.filter((x) => lit.has(x.cell)).map((x) => x.cell));
  const tap = (cell: number) => {
    if (showing || taps.some((x) => x.cell === cell)) return;
    const next = [...taps, { cell, tMs: now() }];
    setTaps(next);
    if (next.filter((x) => lit.has(x.cell)).length === round.lit.length) setTimeout(() => onDone(next), 300);
  };
  return (
    <>
      <p className="cog-prompt" role="status">{showing ? t("cog.cog_pattern_memory.watch") : t("cog.cog_pattern_memory.now")}</p>
      <div className="cog-grid-wrap">
        <Anchor side={anchor} />
        <div className="cog-grid" style={{ gridTemplateColumns: `repeat(${round.cols}, 1fr)` }} data-testid="pattern-grid" data-showing={showing ? 1 : 0}>
          {Array.from({ length: round.cols * round.rows }, (_, i) => {
            const tapped = taps.some((x) => x.cell === i);
            const state = showing && lit.has(i) ? "lit" : hits.has(i) ? "hit" : tapped ? "miss" : "";
            return <button key={i} type="button" className={`cog-cell ${state}`} data-cell={i} data-target={lit.has(i) ? 1 : 0}
              aria-label={t("cog.cell", { n: i + 1 })} aria-pressed={tapped} onClick={() => tap(i)} />;
          })}
        </div>
      </div>
      {!showing && <Button onClick={() => onDone(taps)}>{t("cog.finished")}</Button>}
    </>
  );
}

function SearchBoard({ round, anchor, onDone }: { round: SearchRound; anchor: "left" | "right" | null; onDone: (taps: Tap[]) => void }) {
  const { t, lang } = useT();
  const target = pictureByKey(round.target);
  const [taps, setTaps] = useState<Tap[]>([]);
  const want = new Set(round.targets);
  const found = new Set(taps.filter((x) => want.has(x.cell)).map((x) => x.cell));
  useEffect(() => { tts.speak(t("cog.cog_visual_search.find", { name: target.name[lang] }), lang); }, [round, t, lang, target]);
  const tap = (cell: number) => {
    if (taps.some((x) => x.cell === cell)) return;
    const next = [...taps, { cell, tMs: now() }];
    setTaps(next);
    if (next.filter((x) => want.has(x.cell)).length === round.targets.length) setTimeout(() => onDone(next), 300);
  };
  return (
    <>
      <p className="cog-prompt" role="status">
        {t("cog.cog_visual_search.find", { name: target.name[lang] })} <span className="cog-emoji" aria-hidden="true">{target.emoji}</span>
        {" · "}{t("cog.left", { count: round.targets.length - found.size })}
      </p>
      <div className="cog-grid-wrap">
        <Anchor side={anchor} />
        <div className="cog-grid" style={{ gridTemplateColumns: `repeat(${round.cols}, 1fr)` }} data-testid="search-grid">
          {round.cells.map((k, i) => {
            const p = pictureByKey(k), tapped = taps.some((x) => x.cell === i);
            return <button key={i} type="button" className={`cog-cell pic ${found.has(i) ? "hit" : tapped ? "miss" : ""}`} data-cell={i}
              data-target={want.has(i) ? 1 : 0} aria-label={p.name[lang]} aria-pressed={tapped} onClick={() => tap(i)}>
              <span aria-hidden="true">{p.emoji}</span></button>;
          })}
        </div>
      </div>
      <Button onClick={() => onDone(taps)}>{t("cog.noMore")}</Button>
    </>
  );
}

function SequenceBoard({ round, onDone }: { round: SequenceRound; onDone: (taps: { key: string; tMs: number }[], t0: number) => void }) {
  const { t, lang } = useT();
  const [shown, setShown] = useState(0); // index being shown; === items.length when it is the person's turn
  const [blank, setBlank] = useState(false);
  const [taps, setTaps] = useState<{ key: string; tMs: number }[]>([]);
  const t0 = useRef(0);
  useEffect(() => {
    if (shown >= round.items.length) { t0.current = now(); tts.speak(t("cog.cog_sequence_memory.now"), lang); return; }
    const a = setTimeout(() => setBlank(true), round.showMs);
    const b = setTimeout(() => { setBlank(false); setShown((s) => s + 1); }, round.showMs + 350);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [shown, round, t, lang]);
  const turn = shown >= round.items.length;
  const lastTap = useRef(0);
  const tap = (key: string) => {
    if (!turn || taps.length >= round.items.length) return;
    // Tremor guard: a second tap within 450 ms is a double tap, not the next item.
    if (now() - lastTap.current < 450) return;
    lastTap.current = now();
    const next = [...taps, { key, tMs: now() }];
    setTaps(next);
    if (next.length === round.items.length) setTimeout(() => onDone(next, t0.current), 400);
  };
  if (!turn) {
    const p = pictureByKey(round.items[shown]!);
    return (
      <>
        <p className="cog-prompt" role="status">{t("cog.cog_sequence_memory.watch", { n: shown + 1, total: round.items.length })}</p>
        <div className="cog-show" data-testid="seq-show" data-key={blank ? "" : p.key} aria-live="polite">
          {!blank && <><span className="cog-emoji-xl" aria-hidden="true">{p.emoji}</span><span>{p.name[lang]}</span></>}
        </div>
      </>
    );
  }
  return (
    <>
      <p className="cog-prompt" role="status">{t("cog.cog_sequence_memory.now")}</p>
      <ol className="cog-slots" aria-label={t("cog.yourOrder")}>
        {round.items.map((_, i) => <li key={i} className="cog-slot">{taps[i] ? <span aria-label={pictureByKey(taps[i]!.key).name[lang]}>{pictureByKey(taps[i]!.key).emoji}</span> : i + 1}</li>)}
      </ol>
      <div className="cog-grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, Math.ceil(round.choices.length / 2))}, 1fr)` }} data-testid="seq-choices">
        {round.choices.map((k) => {
          const p = pictureByKey(k);
          return <button key={k} type="button" className="cog-cell pic" data-key={k} aria-label={p.name[lang]} onClick={() => tap(k)}>
            <span aria-hidden="true">{p.emoji}</span><small>{p.name[lang]}</small></button>;
        })}
      </div>
      <Button icon={Undo2} disabled={!taps.length} onClick={() => setTaps((x) => x.slice(0, -1))}>{t("cog.undo")}</Button>
    </>
  );
}

function DailyBoard({ round, onDone }: { round: DailyRound; onDone: (taps: { key: string; tMs: number }[]) => void }) {
  const { t, lang } = useT();
  const task = DAILY_TASKS.find((d) => d.id === round.task)!;
  const [taps, setTaps] = useState<{ key: string; tMs: number }[]>([]);
  const [placed, setPlaced] = useState<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => { tts.speak(t("cog.cog_daily_sequence.task", { task: task.title[lang] }), lang); }, [round, t, lang, task]);
  const tap = (key: string) => {
    const v = canPlace(round, placed, key);
    if (v === "done") return;
    const next = [...taps, { key, tMs: now() }];
    setTaps(next);
    if (v === "ok") {
      const p = [...placed, key];
      setPlaced(p); setHint(null);
      if (p.length === round.steps.length) setTimeout(() => onDone(next), 400);
    } else {
      const h = v === "early" ? t("cog.cog_daily_sequence.early") : t("cog.cog_daily_sequence.notInTask", { task: task.title[lang] });
      setHint(h); tts.speak(h, lang);
    }
  };
  return (
    <>
      <p className="cog-prompt" role="status">{t("cog.cog_daily_sequence.task", { task: task.title[lang] })}</p>
      <ol className="cog-order" aria-label={t("cog.yourOrder")} data-testid="daily-order">
        {placed.map((k) => { const s = round.steps.find((x) => x.key === k)!; return <li key={k}><span aria-hidden="true">{s.emoji}</span> {s.text[lang]}</li>; })}
      </ol>
      {hint && <p className="cog-hint" role="alert">{hint}</p>}
      <div className="cog-cards" data-testid="daily-cards">
        {round.cards.filter((c) => !placed.includes(c.key)).map((c) => (
          <button key={c.key} type="button" className="cog-card" data-key={c.key} data-step={round.steps.findIndex((s) => s.key === c.key)} onClick={() => tap(c.key)}>
            <span className="cog-emoji" aria-hidden="true">{c.emoji}</span><span>{c.text[lang]}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function StroopBoard({ trials, colours, onDone }: { trials: StroopTrial[]; colours: number; onDone: (answers: { key: string; rtMs: number }[]) => void }) {
  const { t, lang } = useT();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<{ key: string; rtMs: number }[]>([]);
  const shownAt = useRef(now());
  const inks = INKS.slice(0, colours);
  useEffect(() => { shownAt.current = now(); }, [i]);
  const trial = trials[i];
  const answer = (key: string) => {
    if (!trial || now() - shownAt.current < 450) return; // tremor guard: a double tap must not answer the next word
    const next = [...answers, { key, rtMs: Math.round(now() - shownAt.current) }];
    setAnswers(next);
    if (next.length === trials.length) onDone(next); else setI(i + 1);
  };
  if (!trial) return null;
  const word = INKS.find((k) => k.key === trial.word)!, ink = INKS.find((k) => k.key === trial.ink)!;
  return (
    <>
      <p className="cog-prompt">{t("cog.cog_stroop.ask")} · {t("cog.trial", { n: i + 1, total: trials.length })}</p>
      <div className="cog-stroop-word" data-testid="stroop-word" data-ink={trial.ink} style={{ color: ink.hex }} aria-label={t("cog.cog_stroop.aria", { word: word.name[lang], ink: ink.name[lang] })}>
        {word.name[lang]}
      </div>
      <div className="cog-inks">
        {inks.map((k) => (
          <button key={k.key} type="button" className="cog-ink" data-ink={k.key} onClick={() => answer(k.key)}>
            <span className="cog-swatch" style={{ background: k.hex }} aria-hidden="true" />{k.name[lang]}
          </button>
        ))}
      </div>
    </>
  );
}

