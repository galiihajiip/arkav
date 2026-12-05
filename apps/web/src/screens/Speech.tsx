/**
 * Speech module (M4): sustained "aaa", "pa-ta-ka", reading aloud, meaningful target phrases, picture naming,
 * melodic/rhythmic phrases and optional free speech. Every number is a personal practice measure compared with the
 * person's own earlier tries; there is no "dysarthria score" for patients (ADR-0005, ADR-0014). Audio never leaves the
 * device; recognition runs on the device (Whisper); only numbers are synced, with consent.
 */
import {
  alignWords, closedSetPick, containsAnswer, ddkMetrics, MELODIES, PICTURES, READ_SENTENCES, scoreMelody, SESSION_ORDER, SPEECH_TASKS,
  TARGET_PHRASES, type Lang, type SpeechTaskId, type WordScore,
} from "@regain/speech";
import { Ear, Mic, Play, RotateCcw, Square, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth, useT } from "../app/context";
import { navigate, useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { Banner, Button, Card, Loading, Meter, Page, Stat } from "../components/ui";
import { addHistory } from "../offline/history";
import { enqueue } from "../offline/outbox";
import { useRecorder, type Recording } from "../speech/useRecorder";
import { ASR_MODEL, useSpeech, type Analysis } from "../speech/useSpeech";

/** Word confidence (teacher-forced Whisper probability) at or above which a target word counts as clear; below
 * UNCLEAR it is highlighted. Set from BM-PHRASE-1 (docs/benchmark/BENCHMARK_REPORT.md §11). */
export const CLEAR = 0.3, UNCLEAR = 0.1;
const BEST_KEY = "regain.speech.best";
const ROTATE_KEY = "regain.speech.rotation";

interface PlanItem { task: SpeechTaskId; item: string | null }
interface ItemResult {
  task: SpeechTaskId; item: string | null; features: Record<string, number>; unclear: string[];
  /** For the result card only (kept in memory, never synced). */
  view: { words?: { word: string; ok: boolean }[]; scores?: WordScore[]; heard?: string; named?: boolean; answer?: string;
    melody?: { expected: "H" | "L"; sung: "H" | "L" | null; match: boolean }[]; recognised: boolean };
  rec: Recording; startedMs: number; endedMs: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const textOf = (task: SpeechTaskId, item: string | null, lang: Lang): string => {
  if (task === "speech_read") return READ_SENTENCES.find((s) => s.id === item)!.text[lang];
  if (task === "speech_phrase") return TARGET_PHRASES.find((s) => s.id === item)!.text[lang];
  if (task === "speech_melody") return MELODIES.find((m) => m.id === item)!.syllables[lang].join(" ");
  return "";
};

/** Picks the next items in a rotation, so a person meets every sentence/picture over a few sessions. */
function buildPlan(tasks: SpeechTaskId[]): PlanItem[] {
  const rot = JSON.parse(localStorage.getItem(ROTATE_KEY) ?? "{}") as Record<string, number>;
  const plan: PlanItem[] = [];
  const pools: Partial<Record<SpeechTaskId, string[]>> = {
    speech_read: READ_SENTENCES.map((s) => s.id), speech_phrase: TARGET_PHRASES.map((s) => s.id),
    speech_naming: PICTURES.map((p) => p.id), speech_melody: MELODIES.map((m) => m.id),
  };
  for (const task of tasks) {
    const pool = pools[task];
    for (let i = 0; i < SPEECH_TASKS[task].items; i++) {
      if (!pool) { plan.push({ task, item: null }); continue; }
      const k = rot[task] ?? 0;
      plan.push({ task, item: pool[k % pool.length]! });
      rot[task] = k + 1;
    }
  }
  localStorage.setItem(ROTATE_KEY, JSON.stringify(rot));
  return plan;
}

const replayMap = () => (window as unknown as { __REGAIN_AUDIO_MAP__?: Record<string, string> }).__REGAIN_AUDIO_MAP__ ?? null;

export function SpeechScreen() {
  const { t, lang, fmt } = useT();
  const { user, consents } = useAuth();
  const q = useRoute().query;
  const rec = useRecorder();
  const sp = useSpeech();
  const [plan, setPlan] = useState<PlanItem[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"intro" | "busy" | "result">("intro");
  const [results, setResults] = useState<(ItemResult | undefined)[]>([]);
  const [current, setCurrent] = useState<ItemResult | null>(null);
  const [done, setDone] = useState<{ saved: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const started = useRef<Date>(new Date());
  const t0 = useRef(performance.now());
  const audioEl = useRef<HTMLAudioElement | null>(null);
  // The example is spoken on request even when spoken instructions are off (the person tapped "Listen").
  const say = (s: string) => tts.speak(s, lang);
  const L = (k: string, v?: Record<string, string | number>) => t(k as never, v as never);

  const startPlan = (tasks: SpeechTaskId[]) => {
    const p = buildPlan(tasks);
    started.current = new Date(); t0.current = performance.now();
    setPlan(p); setIdx(0); setResults([]); setCurrent(null); setDone(null); setPhase("intro");
    if (p.some((i) => SPEECH_TASKS[i.task].asr)) sp.loadAsr();
  };
  // Deep link from a programme item: #/bicara?task=speech_read
  useEffect(() => {
    const task = q.get("task");
    if (task && task in SPEECH_TASKS) startPlan([task as SpeechTaskId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const item = plan?.[idx] ?? null;
  const task = item ? SPEECH_TASKS[item.task] : null;

  async function capture() {
    if (!item || !task) return;
    tts.cancel();
    const key = `${item.task}:${item.item ?? ""}`;
    const map = replayMap();
    (window as unknown as { __REGAIN_AUDIO_REPLAY__?: string | null }).__REGAIN_AUDIO_REPLAY__ = map ? map[key] ?? map[item.task] ?? null : null;
    const startedMs = performance.now() - t0.current;
    const r = await rec.record({ maxSec: task.maxSec, stopSilenceSec: task.stopSilenceSec });
    if (!r) return;
    setPhase("busy"); setFailed(false);
    try {
      const a = await sp.analyse(r.audio);
      const res = await evaluate(item, a, r);
      setCurrent({ ...res, startedMs: Math.round(startedMs), endedMs: Math.round(performance.now() - t0.current) });
    } catch {
      setFailed(true);
    }
    setPhase("result");
  }

  async function evaluate(it: PlanItem, a: Analysis, r: Recording): Promise<Omit<ItemResult, "startedMs" | "endedMs">> {
    const m = a.metrics;
    const features: Record<string, number> = {};
    const view: ItemResult["view"] = { recognised: false };
    let unclear: string[] = [];
    const put = (k: string, v: number | null | undefined) => { if (v !== null && v !== undefined && Number.isFinite(v)) features[k] = r2(v); };
    const recognise = SPEECH_TASKS[it.task].asr && sp.asr === "ready";
    if (it.task === "speech_vowel") {
      put("mpt", m.mpt); put("f0_median", m.f0Median); put("f0_sd_st", m.f0SdSt); put("intensity_sd", m.intensitySd); put("hnr", m.hnrMean);
    } else if (it.task === "speech_pataka") {
      const d = ddkMetrics(a.nuclei);
      put("syllables", d.syllables); put("ddk_rate", d.rate); put("ddk_cv", d.regularityCv);
    } else if (it.task === "speech_melody") {
      const mel = MELODIES.find((x) => x.id === it.item)!;
      const s = scoreMelody(a.pitch, a.nuclei, mel.pattern[lang], mel.beatMs);
      put("pitch_match", s.pitchMatch); put("on_beat", s.onBeat);
      view.melody = s.syllables;
    } else if (it.task === "speech_free") {
      put("speech_rate", m.speechRate); put("articulation_rate", m.articulationRate); put("pause_ratio", m.pauseRatio); put("f0_sd_st", m.f0SdSt);
      if (recognise) { const heard = await sp.transcribe(r.audio, lang); view.heard = heard; view.recognised = true; put("words_heard", heard.split(/\s+/).filter(Boolean).length); }
    } else if (it.task === "speech_read") {
      put("speech_rate", m.speechRate); put("pause_ratio", m.pauseRatio); put("f0_sd_st", m.f0SdSt); put("intensity_sd", m.intensitySd);
      if (recognise) {
        const target = textOf(it.task, it.item, lang);
        const heard = await sp.transcribe(r.audio, lang);
        const al = alignWords(target, heard);
        view.words = al.target.map((w) => ({ word: w.word, ok: w.status === "ok" }));
        view.recognised = true;
        put("words_clear", al.target.filter((w) => w.status === "ok").length); put("words_total", al.target.length); put("wer", Math.min(1, al.wer));
        unclear = al.target.filter((w) => w.status !== "ok").map((w) => w.word);
      }
    } else if (it.task === "speech_phrase") {
      if (recognise) {
        const scores = await sp.score(r.audio, lang, textOf(it.task, it.item, lang));
        view.scores = scores; view.recognised = true;
        unclear = scores.filter((s) => s.score < CLEAR).map((s) => s.word);
        put("phrase_score", scores.reduce((s, w) => s + w.score, 0) / Math.max(1, scores.length));
        put("words_unclear", unclear.length); put("words_total", scores.length);
      }
    } else if (it.task === "speech_naming") {
      const pic = PICTURES.find((p) => p.id === it.item)!;
      view.answer = pic.answers[lang][0]!;
      const firstSyl = a.nuclei[0];
      if (firstSyl !== undefined) put("latency_s", firstSyl);
      if (recognise && !r.noSpeech) {
        // Closed set: score every picture's name against the audio (robust for single words and unclear speech),
        // or accept the answer if free recognition heard it.
        const all = await sp.scoreMany(r.audio, lang, PICTURES.map((p) => p.answers[lang][0]!));
        const scores = Object.fromEntries(PICTURES.map((p, i) => [p.id, all[i]!.reduce((a, w) => a + w.score, 0) / Math.max(1, all[i]!.length)]));
        const pick = closedSetPick(scores, pic.id);
        const heard = await sp.transcribe(r.audio, lang);
        view.named = pick.named || containsAnswer(heard, pic.answers[lang]); view.recognised = true;
        put("named", view.named ? 1 : 0); put("name_share", pick.share);
      }
    }
    return { task: it.task, item: it.item, features, unclear, view, rec: r };
  }

  function next() {
    if (!current || !plan) return;
    // One result per plan position: a retry replaces the earlier try (no penalty).
    const byIdx = [...results]; byIdx[idx] = current;
    const all = byIdx.filter((x): x is ItemResult => !!x);
    setResults(byIdx); setCurrent(null);
    if (idx + 1 < plan.length) { setIdx(idx + 1); setPhase("intro"); }
    else void finish(all);
  }

  async function finish(all: ItemResult[]) {
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    const endedAt = new Date(), sessionId = crypto.randomUUID();
    // Personal bests (the comparison patients see is always with themselves).
    const best = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}") as Record<string, number>;
    for (const r of all) {
      if (r.features.mpt) best.mpt = Math.max(best.mpt ?? 0, r.features.mpt);
      if (r.features.ddk_rate) best.ddk_rate = Math.max(best.ddk_rate ?? 0, r.features.ddk_rate);
    }
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
    await addHistory({ id: sessionId, startedAt: started.current.toISOString(), endedAt: endedAt.toISOString(), exercise: "speech", side: "none",
      reps: all.length, partials: 0, target: plan?.length ?? all.length, synced: canSync ? "queued" : "local_only" }).catch(() => undefined);
    if (canSync && user) {
      const tasks = [...new Set(all.map((r) => r.task))];
      await enqueue(user.id, { sessions: [{ id: sessionId, started_at: started.current.toISOString(), ended_at: endedAt.toISOString(), client_updated_at: endedAt.toISOString(),
        device: {}, model_versions: { asr: `${ASR_MODEL}-q8`, speech_metrics: "praat-compatible@1" },
        attempts: tasks.map((task) => {
          const rs = all.filter((r) => r.task === task);
          return { id: crypto.randomUUID(), exercise_slug: task, exercise_version: SPEECH_TASKS[task].version, side: "none" as const, framing: "audio" as const,
            started_at: started.current.toISOString(), ended_at: endedAt.toISOString(), reps_completed: rs.length,
            // Numbers and the ids of our own practice items only: never a transcript of what the person said.
            summary: { lang, items: rs.map((r) => r.item).filter(Boolean), unclear: [...new Set(rs.flatMap((r) => r.unclear))].slice(0, 20), recognised: rs.some((r) => r.view.recognised) },
            reps: rs.map((r, i) => ({ id: crypto.randomUUID(), idx: i, outcome: "rep" as const, started_ms: r.startedMs, ended_ms: Math.max(r.startedMs, r.endedMs), features: r.features })) };
        }) }] }, sessionId).catch(() => undefined);
    }
    setDone({ saved: canSync });
  }

  const best = useMemo(() => JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}") as Record<string, number>, [done, plan]);
  const play = (url: string) => { audioEl.current?.pause(); audioEl.current = new Audio(url); void audioEl.current.play().catch(() => undefined); };

  // ----- Menu -----
  if (!plan) {
    return (
      <Page title={t("speech.title")} lead={t("speech.lead")}
        primary={<Button variant="primary" block icon={Mic} onClick={() => startPlan(SESSION_ORDER)}>{t("speech.startSession")}</Button>}>
        <Card title={t("speech.sessionTitle")}><p>{t("speech.sessionBody")}</p><p className="muted">{t("speech.privacy")}</p></Card>
        <Card title={t("speech.oneTask")}>
          <ul className="task-list">
            {(Object.keys(SPEECH_TASKS) as SpeechTaskId[]).map((id) => (
              <li key={id}><Button block onClick={() => startPlan([id])}>{L(`speech.task.${id}`)}</Button></li>
            ))}
          </ul>
        </Card>
        <Banner tone="info">{t("speech.notDiagnosis")}</Banner>
      </Page>
    );
  }

  // ----- Session finished -----
  if (done) {
    return (
      <Page title={t("speech.doneTitle")} lead={t("speech.doneLead", { count: results.filter(Boolean).length })}
        primary={<Button variant="primary" block icon={Mic} onClick={() => startPlan(SESSION_ORDER)}>{t("speech.again")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
        <div className="stats" data-testid="speech-summary">
          {results.filter((r): r is ItemResult => !!r).map((r, i) => <Stat key={i} label={L(`speech.task.${r.task}`)} value={summaryValue(r)} />)}
        </div>
        <Banner tone={done.saved ? "ok" : "info"}>{t(done.saved ? "ex.savedQueued" : user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>
        <p className="muted">{t("speech.notDiagnosis")}</p>
      </Page>
    );
  }

  function summaryValue(r: ItemResult): string {
    const f = r.features;
    switch (r.task) {
      case "speech_vowel": return f.mpt !== undefined ? t("speech.unit.seconds", { n: fmt.number(f.mpt, 1) }) : "–";
      case "speech_pataka": return f.ddk_rate !== undefined ? t("speech.unit.perSecond", { n: fmt.number(f.ddk_rate, 1) }) : "–";
      case "speech_read": return f.words_total ? t("speech.read.clearCount", { n: f.words_clear ?? 0, total: f.words_total }) : t("speech.recorded");
      case "speech_phrase": return f.phrase_score !== undefined ? fmt.percent(f.phrase_score) : t("speech.recorded");
      case "speech_naming": return f.named === undefined ? t("speech.recorded") : f.named ? t("speech.naming.yes") : t("speech.naming.notYet");
      case "speech_melody": return f.pitch_match !== undefined ? fmt.percent(f.pitch_match) : "–";
      default: return f.speech_rate !== undefined ? t("speech.unit.sylPerSecond", { n: fmt.number(f.speech_rate, 1) }) : t("speech.recorded");
    }
  }

  // ----- One item -----
  const text = item ? textOf(item.task, item.item, lang) : "";
  const pic = item?.task === "speech_naming" ? PICTURES.find((p) => p.id === item.item)! : null;
  const mel = item?.task === "speech_melody" ? MELODIES.find((m) => m.id === item.item)! : null;
  const needsAsr = !!task?.asr;
  const recording = rec.status === "countdown" || rec.status === "recording";
  const exampleText = item?.task === "speech_vowel" ? t("speech.vowel.example") : item?.task === "speech_pataka" ? t("speech.pataka.example") : text;

  return (
    <Page title={L(`speech.task.${item!.task}`)} step={t("speech.step", { n: idx + 1, total: plan.length })}
      lead={L(`speech.instr.${item!.task}`)}
      primary={phase === "result"
        ? <Button variant="primary" block icon={Play} onClick={next}>{idx + 1 < plan.length ? t("speech.next") : t("speech.finish")}</Button>
        : recording
          ? <Button variant="primary" block icon={Square} onClick={rec.stop} className="btn-record">{t("speech.stop")}</Button>
          : <Button variant="primary" block icon={Mic} onClick={() => void capture()} disabled={phase === "busy"} className="btn-record">{t("speech.record")}</Button>}
      secondary={<Button block onClick={() => { rec.release(); setPlan(null); }}>{t("speech.quit")}</Button>}>
      <div className="speech-prompt" data-testid="speech-prompt" data-task={item!.task} data-item={item!.item ?? ""}>
        {item!.task === "speech_vowel" && <p className="speech-big" lang={lang}>aaa…</p>}
        {item!.task === "speech_pataka" && <p className="speech-big" lang={lang}>pa – ta – ka</p>}
        {(item!.task === "speech_read" || item!.task === "speech_phrase") && <p className="speech-big" lang={lang}>{text}</p>}
        {pic && <p className="speech-picture" role="img" aria-label={t("speech.naming.pictureLabel")}>{pic.emoji}</p>}
        {mel && (
          <ol className="melody" aria-label={t("speech.melody.label")}>
            {mel.syllables[lang].map((s, i) => (
              <li key={i} className={`melody-syl melody-${mel.pattern[lang][i] === "H" ? "high" : "low"} ${recording && rec.status === "recording" && Math.floor((rec.elapsed * 1000) / mel.beatMs) === i ? "melody-now" : ""}`}>
                <span>{s}</span><span className="sr-only">{mel.pattern[lang][i] === "H" ? t("speech.melody.high") : t("speech.melody.low")}</span>
              </li>
            ))}
          </ol>
        )}
        {item!.task === "speech_free" && <p className="speech-big">{t("speech.free.prompt")}</p>}
      </div>

      {phase === "intro" && !recording && (
        <Button icon={Volume2} onClick={() => say(exampleText)}>{t("speech.listen")}</Button>
      )}
      {needsAsr && sp.asr === "loading" && <Banner tone="info" live>{t("speech.asrLoading", { pct: Math.round(sp.progress * 100) })}</Banner>}
      {needsAsr && sp.asr === "error" && <Banner tone="warning">{t("speech.asrFailed")}</Banner>}
      {rec.status === "error" && rec.error && <Banner tone="error" title={t("speech.micProblem")}>{L(`mic.${rec.error}`)}</Banner>}

      {rec.status === "countdown" && <p className="speech-count" aria-live="assertive" data-testid="countdown">{rec.count}</p>}
      {rec.status === "recording" && (
        <div aria-live="polite" data-testid="recording">
          <p className="speech-rec"><span className="rec-dot" aria-hidden="true" /> {t("speech.recording")} · {fmt.number(rec.elapsed, 1)} s</p>
          <Meter label={t("speech.level")} value={rec.level} valueText={rec.level > 0.66 ? t("speech.levelLoud") : rec.level > 0.25 ? t("speech.levelGood") : t("speech.levelQuiet")} />
          <p className="muted">{t("speech.autoStop")}</p>
        </div>
      )}
      {phase === "busy" && <Loading label={t("speech.analysing")} />}

      {phase === "result" && failed && <Banner tone="warning">{t("speech.analysisFailed")}</Banner>}
      {phase === "result" && current && (
        <section className="card" data-testid="speech-result" aria-live="polite">
          <h2 className="card-title">{t("speech.resultTitle")}</h2>
          {current.rec.noSpeech && <Banner tone="warning">{t("speech.noSpeech")}</Banner>}
          {!current.rec.noSpeech && current.rec.noiseDb > -45 && <Banner tone="info">{t("speech.noisy")}</Banner>}
          {current.rec.clipped && <Banner tone="info">{t("speech.clipped")}</Banner>}
          <ResultBody r={current} best={best} />
          <div className="actions">
            <Button icon={Ear} onClick={() => play(current.rec.blobUrl)}>{t("speech.playMine")}</Button>
            {exampleText && <Button icon={Volume2} onClick={() => say(exampleText)}>{t("speech.playModel")}</Button>}
            <Button icon={RotateCcw} onClick={() => { setCurrent(null); setPhase("intro"); }}>{t("speech.retry")}</Button>
          </div>
          <p className="muted">{t("speech.retryNoPenalty")}</p>
        </section>
      )}
    </Page>
  );

  function ResultBody({ r, best }: { r: ItemResult; best: Record<string, number> }) {
    const f = r.features;
    switch (r.task) {
      case "speech_vowel":
        return (
          <div className="stats">
            <Stat label={t("speech.vowel.mpt")} value={t("speech.unit.seconds", { n: fmt.number(f.mpt ?? 0, 1) })}
              hint={best.mpt ? t("speech.best", { v: t("speech.unit.seconds", { n: fmt.number(best.mpt, 1) }) }) : undefined} />
            {f.f0_sd_st !== undefined && <Stat label={t("speech.vowel.steady")} value={f.f0_sd_st < 0.5 ? t("speech.steady.very") : f.f0_sd_st < 1.5 ? t("speech.steady.ok") : t("speech.steady.wobbly")} />}
          </div>
        );
      case "speech_pataka":
        return (
          <div className="stats">
            <Stat label={t("speech.pataka.syllables")} value={fmt.number(f.syllables ?? 0)} />
            <Stat label={t("speech.pataka.rate")} value={f.ddk_rate !== undefined ? t("speech.unit.perSecond", { n: fmt.number(f.ddk_rate, 1) }) : "–"}
              hint={best.ddk_rate ? t("speech.best", { v: t("speech.unit.perSecond", { n: fmt.number(best.ddk_rate, 1) }) }) : undefined} />
            {f.ddk_cv !== undefined && <Stat label={t("speech.pataka.rhythm")} value={f.ddk_cv < 0.15 ? t("speech.steady.very") : f.ddk_cv < 0.3 ? t("speech.steady.ok") : t("speech.steady.wobbly")} />}
          </div>
        );
      case "speech_read":
        return (
          <>
            {r.view.words ? (
              <>
                <p className="speech-score" data-testid="clear-count">{t("speech.read.clear", { n: f.words_clear ?? 0, total: f.words_total ?? 0 })}</p>
                <p className="word-chips" lang={lang}>{r.view.words.map((w, i) => <span key={i} className={`chip ${w.ok ? "chip-ok" : "chip-unclear"}`}>{w.word}{!w.ok && <span className="sr-only"> ({t("speech.unclearWord")})</span>}</span>)}</p>
              </>
            ) : <p>{t("speech.acousticOnly")}</p>}
            {f.speech_rate !== undefined && <div className="stats"><Stat label={t("speech.rate")} value={t("speech.unit.sylPerSecond", { n: fmt.number(f.speech_rate, 1) })} /></div>}
          </>
        );
      case "speech_phrase":
        return r.view.scores ? (
          <>
            <p className="speech-score" data-testid="phrase-score">{t("speech.phrase.score", { pct: fmt.percent(f.phrase_score ?? 0) })}</p>
            <p className="word-chips" lang={lang}>{r.view.scores.map((w, i) => (
              <span key={i} className={`chip ${w.score >= CLEAR ? "chip-ok" : w.score >= UNCLEAR ? "chip-mid" : "chip-unclear"}`}>
                {w.word}<span className="sr-only"> ({w.score >= CLEAR ? t("speech.clearWord") : t("speech.unclearWord")})</span>
              </span>))}</p>
            {r.unclear.length > 0 ? <p>{t("speech.phrase.practise", { words: r.unclear.join(", ") })}</p> : <p>{t("speech.phrase.allClear")}</p>}
          </>
        ) : <p>{t("speech.acousticOnly")}</p>;
      case "speech_naming":
        return r.view.recognised
          ? <p className="speech-score" data-testid="naming-result">{r.view.named ? t("speech.naming.correct", { word: r.view.answer! }) : t("speech.naming.hint", { word: r.view.answer! })}</p>
          : <p>{t("speech.naming.answerIs", { word: r.view.answer! })}</p>;
      case "speech_melody":
        return (
          <>
            <p className="speech-score">{t("speech.melody.result", { pct: fmt.percent(f.pitch_match ?? 0), beat: fmt.percent(f.on_beat ?? 0) })}</p>
            <ol className="melody melody-result">{r.view.melody?.map((s, i) => (
              <li key={i} className={`melody-syl melody-${s.expected === "H" ? "high" : "low"} ${s.match ? "melody-match" : ""}`}>
                <span aria-hidden="true">{s.match ? "✓" : "·"}</span><span className="sr-only">{s.match ? t("speech.melody.matched") : t("speech.melody.notMatched")}</span>
              </li>))}</ol>
          </>
        );
      default:
        return (
          <div className="stats">
            {f.speech_rate !== undefined && <Stat label={t("speech.rate")} value={t("speech.unit.sylPerSecond", { n: fmt.number(f.speech_rate, 1) })} />}
            {f.pause_ratio !== undefined && <Stat label={t("speech.pauses")} value={fmt.percent(f.pause_ratio)} />}
            {r.view.heard !== undefined && <Stat label={t("speech.free.heard")} value={r.view.heard || "–"} hint={t("speech.free.private")} />}
          </div>
        );
    }
  }
}
