/**
 * Exercise module (container): setup → [healthy-hand reference] → framing assistant → calibration → live reps →
 * done (summary + how did it feel). The finished session is stored on the device and, for a patient who allowed
 * cloud sync, queued for upload with per-rep metrics and a downsampled landmark trace for the therapist's replay.
 */
import {
  calibrateFromSamples, checkQuality, clipRecord, CompensationMonitor, EXERCISES, ExerciseRunner, exerciseById,
  fingerExtension, fingerMatch, RECOMMENDED_REPS, type PersonalModel, type RepLabel, type TrainMetrics,
  overallMatch, PersonAnchor, torsoPoints, type CompKind,
  pickHand, ReferenceRecorder, signal, type Calibration, type ExerciseDefinition, type Five, type Frame, type Framing,
  type RunnerState, type Side,
} from "@regain/vision";
import { Gamepad2, Hand, Mic, Play, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAuth, usePrefs, useT } from "../app/context";
import { href, navigate, useRoute } from "../app/router";
import { tts } from "../audio/tts";
import { listen, voiceSupported, type Command } from "../audio/voice";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useFraming } from "../camera/framing";
import { useCamera } from "../camera/useCamera";
import { Exemplar } from "../components/Exemplar";
import { HandDiagram } from "../components/HandDiagram";
import { Banner, Button, Card, ChoiceGroup, LinkButton, Page, Stat, Toggle } from "../components/ui";
import {
  loadReference, meanFive, otherSide, referenceCalibration, saveCalibration, saveReference, type StoredReference,
} from "../hand/handStore";
import { repFeatures, summarise } from "../hand/summary";
import { TraceRecorder } from "../hand/trace";
import { addHistory } from "../offline/history";
import { enqueue, flush } from "../offline/outbox";
import { api, ApiError, unwrap } from "@regain/api-client";
import { loadModel, trainAndSave, type Caution } from "../personal/models";
import { adviceFor, lighter, loadEntries } from "../tools/journal";
import { eventForRep, IdleWatch, LinePicker } from "../coach/voiceCoach";
import { useVision } from "../vision/useVision";
import { buildSyncBody, type RecordedRep } from "./exerciseRecord";
import { drawOverlay } from "./overlay";

type Phase = "setup" | "ref" | "ref_arm" | "framing" | "cal_rest" | "cal_target" | "run" | "done";
const ARM_REF_MS = 6000;
const armRefKey = (ex: string, healthy: Side) => `regain.armRef.${ex}.${healthy}`;
const CAL_MS = 3000;
const AUTOCAL_MS = 8000; // demo mode watches several repetitions before setting the target
const REF_TAKES = 3, REF_TAKE_MS = 3000, REF_PAUSE_MS = 1500;
/** Exercises where opening is compared finger by finger with the healthy hand. */
const REF_EXERCISES = new Set(["open_hand", "finger_spread"]);
const FINGER_KEYS = ["finger.thumb", "finger.index", "finger.middle", "finger.ring", "finger.pinky"] as const;

export function ExerciseScreen() {
  const { t, tAny, lang, fmt } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const route = useRoute();
  const params = route.query;
  const autocal = params.get("autocal") === "1"; // demo/test mode (labelled on screen)
  // M11 calibration session: a verified therapist records the patient's repetitions (in person, on the therapist's
  // device) and labels each one as it happens; a personal model is trained from them at the end (ADR-0016).
  const calibrating = params.get("calibrate") === "1" && user?.role === "therapist";
  const subjectId = calibrating ? params.get("patient") : user?.role === "patient" ? user.id : null;
  const caution: Caution = params.get("caution") === "careful" ? "careful" : "normal";
  // The exercised side is always confirmed by the person (setup), never taken from the model's handedness label alone.
  const defaultSide: Side = (params.get("side") as Side) ?? (patient?.profile.affected_side === "left" ? "left" : "right");
  const [exId, setExId] = useState(params.get("ex") ?? "open_hand");
  const [side, setSide] = useState<Side>(defaultSide);
  const def = (exerciseById(exId) ?? EXERCISES[0]) as ExerciseDefinition;
  const bothFramings = Boolean(def.signals.close_up && def.signals.upper_body);
  const [framingChoice, setFramingChoice] = useState<Framing | null>((params.get("framing") as Framing) ?? null);
  const framing: Framing = framingChoice && def.signals[framingChoice] ? framingChoice : def.signals.close_up ? "close_up" : "upper_body";
  // Options: posture reminders (opt-in, ADR-0012), motion amplification (training aid), caregiver confirmation.
  const [postureCues, setPostureCues] = useState(params.get("cues") === "1");
  const [amplify, setAmplify] = useState<number>(Math.min(3, Math.max(1, Number(params.get("amp")) || 1)));
  const [caregiverOk, setCaregiverOk] = useState(false);
  const measuresPosture = Boolean(def.compensation) && framing === "upper_body";
  const [armRef, setArmRef] = useState<number | null>(null);
  useEffect(() => {
    const v = Number(localStorage.getItem(armRefKey(def.id, side === "left" ? "right" : "left")));
    setArmRef(Number.isFinite(v) && v > 0 ? v : null);
  }, [def.id, side]);
  const models = useMemo(() => (def.needsHand ? (framing === "close_up" ? ["hand"] : ["hand", "pose"]) : ["pose"]) as ("hand" | "pose")[], [def, framing]);
  const L = useCallback((x: { id: string; en: string }) => x[lang], [lang]);
  const usesRef = REF_EXERCISES.has(def.id);
  const [reference, setReference] = useState<StoredReference | null>(() => loadReference(otherSide(defaultSide)));
  useEffect(() => setReference(loadReference(otherSide(side))), [side]);

  const [phase, setPhaseState] = useState<Phase>("setup");
  const phaseRef = useRef<Phase>("setup");
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const [state, setState] = useState<RunnerState | null>(null);
  const [calLeft, setCalLeft] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [saved, setSaved] = useState<"queued" | "local_only" | null>(null);
  const [feeling, setFeeling] = useState<number | null>(null);
  const [liveMatch, setLiveMatch] = useState<Five | null>(null);
  const [symmetryShown, setSymmetryShown] = useState<number | null>(null);
  const [refTake, setRefTake] = useState(0);
  const [thumbTarget, setThumbTarget] = useState<1 | 2 | 3 | 4>(1);
  const [touched, setTouched] = useState<Five>([0, 0, 0, 0, 0]);
  const [summary, setSummary] = useState<ReturnType<typeof summarise> & { match: number; matchFive: Five | null } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const samples = useRef<{ rest: number[]; target: number[]; t0: number }>({ rest: [], target: [], t0: 0 });
  const runner = useRef<ExerciseRunner | null>(null);
  const cal = useRef<Calibration | null>(null);
  const rec = useRef<{
    startedAt: Date; perf0: number; reps: RecordedRep[]; quality: Record<string, number>; calId: string; sessionId: string;
    trace: TraceRecorder; peakMatches: Five[]; repBest: Five | null;
  } | null>(null);
  const compMon = useRef<CompensationMonitor | null>(null);
  const pmodel = useRef<{ model: PersonalModel; version: number } | null>(null);
  const [modelVersion, setModelVersion] = useState<number | null>(null);
  const [verdictShown, setVerdictShown] = useState<"good" | "again" | "abstain" | null>(null);
  const [labels, setLabels] = useState<Record<number, RepLabel | "skip">>({});
  const [lastRepIdx, setLastRepIdx] = useState<number | null>(null);
  const [calResult, setCalResult] = useState<{ version: number; metrics: TrainMetrics } | { error: string; labelled: number } | null>(null);
  // A tiring or painful day in the journal makes the session lighter (never harder); calibration keeps its count.
  const advice = adviceFor(loadEntries(user?.id ?? "guest"));
  // Today's dose from the adaptive plan (Home passes reps × sets), within the therapist's limits.
  const planned = Math.max(0, Math.min(100, (Number(params.get("reps")) || 0) * (Number(params.get("sets")) || 1)));
  const target = calibrating ? Math.min(20, Math.max(4, Number(params.get("n")) || RECOMMENDED_REPS))
    : lighter(planned > 0 ? planned : def.defaultSets.reps, advice);
  const picker = useRef(new LinePicker(Date.now() % 997 + 1));
  const idle = useRef(new IdleWatch());
  const anchor = useRef<PersonAnchor | null>(null);
  const armRefRec = useRef<{ values: number[]; t0: number } | null>(null);
  const [compCue, setCompCue] = useState<CompKind | null>(null);
  const refRec = useRef<{ rec: ReferenceRecorder; takeStart: number; lastT: number; pauseUntil: number; failures: number } | null>(null);
  const lastMatchAt = useRef(0);
  const thumbTargetRef = useRef<1 | 2 | 3 | 4>(1);
  const lastSpoken = useRef("");
  const framingAssist = useFraming();

  const say = useCallback((text: string) => { lastSpoken.current = text; tts.speak(text, lang); }, [lang]);
  useEffect(() => { (tts as { enabled: boolean }).enabled = prefs.voice; }, [prefs.voice]);

  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });

  const startCalibration = useCallback(() => {
    samples.current = { rest: [], target: [], t0: 0 };
    compMon.current = measuresPosture ? new CompensationMonitor() : null;
    setPhase("cal_rest");
    say(autocal ? t("ex.autocal") : t("ex.calRest"));
  }, [autocal, say, t, measuresPosture]);

  const finishReference = useCallback(() => {
    const r = refRec.current?.rec.result();
    refRec.current = null;
    if (r) {
      const stored: StoredReference = { ...r, side: otherSide(side), recordedAt: new Date().toISOString() };
      saveReference(stored);
      setReference(stored);
      if (user?.role === "patient" && consents.cloud_sync) void enqueue(user.id, { calibrations: [referenceCalibration(stored, def.id)] });
      say(t("ref.done"));
    } else {
      say(t("ref.failed"));
    }
    framingAssist.reset();
    setPhase("framing");
  }, [side, user, consents.cloud_sync, def.id, say, t, framingAssist]);

  const onFrame = useCallback((f: Frame) => {
    if (canvasRef.current && videoRef.current) drawOverlay(canvasRef.current, videoRef.current, f);
    const ph = phaseRef.current;
    if (ph === "ref") {
      // Healthy-hand reference: three takes of the healthy hand opened wide. Each take counts only time with the hand in
      // view, and restarts after a gap (the AI may restart on another processor when the camera starts).
      const rr = refRec.current;
      if (!rr) return;
      const h = pickHand(f, otherSide(side));
      if (rr.lastT && f.tMs - rr.lastT > 700) rr.takeStart = 0;
      rr.lastT = f.tMs;
      if (f.tMs < rr.pauseUntil) { setCalLeft(0); return; }
      if (!h) { rr.takeStart = 0; return; }
      if (!rr.takeStart) rr.takeStart = f.tMs;
      rr.rec.push(h);
      const left = REF_TAKE_MS - (f.tMs - rr.takeStart);
      setCalLeft(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
        if (!rr.rec.endTake()) rr.failures++;
        rr.takeStart = 0;
        rr.pauseUntil = f.tMs + REF_PAUSE_MS;
        if (rr.rec.count >= REF_TAKES || rr.failures > 4) finishReference();
        else setRefTake(rr.rec.count);
      }
      return;
    }
    if (ph === "ref_arm") {
      // Unaffected arm: a few comfortable movements give its range, so the affected arm can be compared (symmetry).
      const ar = armRefRec.current;
      if (!ar) return;
      if (!ar.t0) ar.t0 = f.tMs;
      const v = signal(def.signals[framing]!, f, otherSide(side));
      if (Number.isFinite(v)) ar.values.push(v);
      const left = ARM_REF_MS - (f.tMs - ar.t0);
      setCalLeft(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
        try {
          const c = calibrateFromSamples(ar.values, def.direction);
          const range = Math.abs(c.target - c.rest);
          localStorage.setItem(armRefKey(def.id, otherSide(side)), String(range));
          setArmRef(range);
          say(t("armRef.done"));
        } catch { say(t("ref.failed")); }
        armRefRec.current = null;
        framingAssist.reset();
        setPhase("framing");
      }
      return;
    }
    if (ph === "framing") {
      const q = checkQuality(f, framing, def.needsHand, def.poseLandmarks[side], side);
      // The person's position while well framed becomes the anchor (pose models can latch onto a coat or cloth).
      if (framing === "upper_body") {
        if (!anchor.current) anchor.current = new PersonAnchor();
        if (q.ok) anchor.current.add(f);
      }
      if (framingAssist.push(q.ok, q.issue, f.tMs)) { anchor.current?.finish(); startCalibration(); }
      return;
    }
    const sameP = !anchor.current?.ready || anchor.current.same(f);
    const raw = sameP ? signal(def.signals[framing]!, f, side) : NaN;
    const s = samples.current;
    if (ph === "cal_rest" || ph === "cal_target") {
      if (!s.t0) s.t0 = f.tMs;
      const left = (autocal ? AUTOCAL_MS : CAL_MS) - (f.tMs - s.t0);
      setCalLeft(Math.max(0, Math.ceil(left / 1000)));
      if (Number.isFinite(raw)) (ph === "cal_rest" ? s.rest : s.target).push(raw);
      // Resting posture for the compensation indicators: the calibration's rest phase (first 2 s in automatic mode,
      // stretched to 3.5 s when tracking is slow, e.g. a busy phone at 2–3 fps, so the 5 samples it needs still arrive
      // and posture is not silently left unmeasured).
      const restWindow = compMon.current && compMon.current.baselineCount < 5 ? 3500 : 2000;
      if (compMon.current && sameP && (ph === "cal_rest") && (!autocal || f.tMs - s.t0 < restWindow)) {
        const tp = torsoPoints(f);
        compMon.current.addBaseline(tp.l, tp.r, tp.head);
      }
      if (left <= 0) {
        s.t0 = 0;
        if (ph === "cal_rest" && !autocal) { setPhase("cal_target"); say(t("ex.calTarget")); return; }
        try {
          cal.current = calibrateFromSamples(autocal ? s.rest : [...s.rest, ...s.target], def.direction);
          saveCalibration(def.id, side, cal.current);
          const mon = compMon.current && compMon.current.finishBaseline() ? compMon.current : undefined;
          runner.current = new ExerciseRunner(def, { side, framing, calibration: cal.current, compensation: mon,
            compensationCues: postureCues && Boolean(mon), amplify, anchor: anchor.current?.ready ? anchor.current : undefined,
            personalModel: calibrating ? undefined : pmodel.current?.model });
          rec.current = { startedAt: new Date(), perf0: f.tMs, reps: [], quality: {}, calId: crypto.randomUUID(),
            sessionId: crypto.randomUUID(), trace: new TraceRecorder(side, def.needsHand ? "hand" : "arm"), peakMatches: [], repBest: null };
          thumbTargetRef.current = 1; setThumbTarget(1); setTouched([0, 0, 0, 0, 0]);
          setPhase("run");
          say(L(def.cues.start));
        } catch {
          s.rest = []; s.target = [];
          setPhase("cal_rest");
          say(t("ex.calRetry"));
        }
      }
      return;
    }
    if (ph === "run" && runner.current && rec.current) {
      const st = runner.current.push(f);
      const r = rec.current;
      r.trace.push(f);
      if (!st.quality.ok && st.quality.issue) r.quality[st.quality.issue] = (r.quality[st.quality.issue] ?? 0) + 1;
      // Live per-finger match against the healthy hand (≈ 6 updates per second is plenty for the picture).
      let frameMatch: Five | null = null;
      if (usesRef && reference) {
        frameMatch = fingerMatch(fingerExtension(pickHand(f, side)), reference);
        if (f.tMs - lastMatchAt.current > 160) { lastMatchAt.current = f.tMs; setLiveMatch(frameMatch); }
        // Best opening of each finger during this repetition (the event fires when the hand is back at rest).
        const fm = frameMatch;
        r.repBest = r.repBest ? r.repBest.map((v, i) => (Number.isFinite(fm[i]!) ? Math.max(Number.isFinite(v) ? v : 0, fm[i]!) : v)) as Five : fm;
      }
      const ev = st.event;
      if (ev) {
        const idx = r.reps.length;
        if (ev.type === "aborted") r.reps.push({ idx, outcome: "aborted", startMs: ev.atMs - r.perf0, endMs: ev.atMs - r.perf0, peak: null, score: null });
        else {
          const features = repFeatures(st.metrics, st.touched);
          if (st.metrics && Number.isFinite(st.metrics.romRaw)) features.rom_raw = Math.round(st.metrics.romRaw * 1000) / 1000;
          if (st.comp) for (const k of ["lean", "hiking"] as const) if (Number.isFinite(st.comp[k])) features[`comp_${k}`] = Math.round(st.comp[k] * 1000) / 1000;
          if (r.repBest && ev.type === "rep") {
            r.peakMatches.push(r.repBest);
            const om = overallMatch(r.repBest);
            if (Number.isFinite(om)) features.match = Math.round(om * 1000) / 1000;
          }
          Object.assign(features, clipRecord(st.clip)); // kinematic features: what a personal model is trained on
          r.reps.push({ idx, outcome: ev.type, startMs: ev.startMs - r.perf0, endMs: ev.endMs - r.perf0, peak: ev.peak,
            score: st.verdict ? st.verdict.pComplete : null, abstained: st.verdict?.kind === "abstain", features });
          if (calibrating) setLastRepIdx(idx);
          if (st.verdict) {
            // Personal model: a score only when it is sure; otherwise a neutral word and the therapist reviews the rep.
            const v = st.verdict.kind === "abstain" ? "abstain" : st.verdict.pComplete >= 0.5 ? "good" : "again";
            setVerdictShown(v);
            if (v === "abstain") say(t("pm.abstainSpoken"));
          }
        }
        r.repBest = null;
        // Thumb opposition: walk through index → little finger; a touch on the right finger lights it up.
        if (def.id === "thumb_opposition" && ev.type === "rep" && st.touched) {
          setTouched((prev) => { const n = [...prev] as Five; n[st.touched!] = 1; return n; });
          if (st.touched === thumbTargetRef.current) {
            const next = (thumbTargetRef.current % 4) + 1 as 1 | 2 | 3 | 4;
            thumbTargetRef.current = next; setThumbTarget(next);
            if (next === 1) setTouched([0, 0, 0, 0, 0]);
            say(t("ex.thumbNext", { finger: t(FINGER_KEYS[next]) }));
          }
        }
      }
      setState(st);
      if (st.compCue) { setCompCue(st.compCue); say(t(`comp.${st.compCue}`)); setTimeout(() => setCompCue(null), 4000); }
      else if (ev && ev.type !== "aborted" && !(def.id === "thumb_opposition" && ev.type === "rep")) {
        // Voice coach: milestones (halfway, two left, last) and rotating praise; varied encouragement after a partial.
        idle.current.activity(f.tMs);
        say(tAny(picker.current.next(ev.type === "rep" ? eventForRep(st.reps, target) : "partial"), "vc.good.0"));
      } else if (st.cue && !ev) say(L(st.cue));
      else if (idle.current.check(f.tMs)) say(tAny(picker.current.next("idle"), "vc.idle.0"));
      if (st.reps >= target) {
        setPhase("done"); say(t("ex.doneSpeak", { reps: st.reps }));
        // Calibration: the therapist labels the last movement(s) on the result page, then saves and trains.
        if (calibrating) finalState.current = st; else void save(st);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, framing, side, autocal, lang, startCalibration, reference, usesRef, finishReference, postureCues, amplify, calibrating, target, t, tAny]);

  const vision = useVision(videoRef, models, onFrame);

  async function save(final: RunnerState | null) {
    const r = rec.current;
    if (!r || !cal.current || r.reps.length === 0 || saved) return;
    const endedAt = new Date();
    const sum = summarise(r.reps.map((x) => ({ outcome: x.outcome, endMs: x.endMs, metrics: x.features && "rom" in x.features
      ? { rom: x.features.rom!, holdMs: x.features.hold_ms ?? 0, durationMs: x.features.duration_ms ?? 0, peakSpeed: x.features.peak_speed ?? NaN,
        ldlj: x.features.ldlj ?? NaN, tremor: x.features.tremor ?? NaN, romRaw: x.features.rom_raw ?? NaN } : null })), def.id);
    const matchFive = r.peakMatches.length ? meanFive(r.peakMatches) : null;
    const romRaws = r.reps.filter((x) => x.outcome === "rep").map((x) => x.features?.rom_raw).filter((v): v is number => Number.isFinite(v));
    const romRawMean = romRaws.length ? romRaws.reduce((a, b) => a + b, 0) / romRaws.length : NaN;
    const symmetry = armRef && cal.current ? Math.abs(cal.current.target - cal.current.rest) / armRef : NaN;
    setSymmetryShown(Number.isFinite(symmetry) ? symmetry : null);
    setSummary({ ...sum, match: matchFive ? overallMatch(matchFive) : NaN, matchFive });
    const reps = final?.reps ?? sum.reps;
    const canSync = (user?.role === "patient" && consents.cloud_sync === true) || (calibrating && Boolean(subjectId));
    try {
      if (!calibrating) await addHistory({ id: r.sessionId, startedAt: r.startedAt.toISOString(), endedAt: endedAt.toISOString(), exercise: def.id,
        side, reps, partials: final?.partials ?? sum.partials, target: def.defaultSets.reps, synced: canSync ? "queued" : "local_only" });
      if (canSync && user) {
        const round = (x: number, d = 3) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : undefined);
        const summaryNumbers = Object.fromEntries(Object.entries({
          rom_mean: round(sum.rom), hold_ms_mean: round(sum.holdMs, 0), ldlj_mean: round(sum.ldlj), tremor_mean: round(sum.tremor, 4),
          tap_rate: round(sum.tapRate), tap_cv: round(sum.tapCv), match_mean: round(matchFive ? overallMatch(matchFive) : NaN),
          rom_raw_mean: round(romRawMean), symmetry: round(symmetry), amplify: amplify > 1 ? amplify : undefined,
          posture_measured: measuresPosture ? 1 : undefined, posture_cues: measuresPosture && postureCues ? 1 : undefined,
          depth_partial: def.bestView === "side" && framing === "upper_body" ? 1 : undefined,
        }).filter(([, v]) => v !== undefined)) as Record<string, number>;
        if (pmodel.current && !calibrating) summaryNumbers.personal_model_version = pmodel.current.version;
        if (calibrating) summaryNumbers.calibration_session = 1;
        const body = buildSyncBody({ sessionId: r.sessionId, calibrationId: r.calId, def, side, framing,
          startedAt: r.startedAt, endedAt, calibration: cal.current, reps: r.reps, quality: r.quality, summary: summaryNumbers,
          trace: r.trace.result(), device: { delegate: vision.stats.delegate, fps: vision.stats.fps, inferMs: vision.stats.inferMs } });
        await enqueue(subjectId!, body, r.sessionId);
        if (calibrating) void finishCalibration(body.sessions![0]!.attempts![0]!.reps!.map((x) => x.id));
      }
      setSaved(canSync ? "queued" : "local_only");
    } catch (e) {
      console.warn("could not store the session on this device", e);
    }
  }

  /** Calibration: upload now, attach the therapist's labels, then train and store a new personal-model version. */
  async function finishCalibration(repIds: string[]) {
    const lab = labelsRef.current;
    const todo = repIds.map((id, i) => [id, lab[i]] as const).filter((x): x is readonly [string, RepLabel] => Boolean(x[1]) && x[1] !== "skip");
    try {
      const fr = await flush();
      if (fr.error) throw new Error(fr.error);
      for (const [id, label] of todo) unwrap(await api.PUT("/api/v1/reps/{rep_id}/label", { params: { path: { rep_id: id } }, body: { label } }));
    } catch (e) {
      console.warn("calibration upload failed", e);
      // 403: an unverified therapist account (labels need an admin-verified therapist), or no cloud-sync consent.
      const forbidden = (e instanceof ApiError && e.status === 403) || /forbidden|consent/.test(String(e));
      setCalResult({ error: forbidden ? "pm.notAllowed" : "pm.uploadFailed", labelled: todo.length });
      return;
    }
    try {
      // Trains on every labelled repetition of this exercise and side on the server, including earlier sessions.
      setCalResult(await trainAndSave(subjectId!, def.id, side, caution));
    } catch (e) {
      setCalResult({ error: /need at least/.test(String(e)) ? "pm.needMore" : "pm.trainFailed", labelled: todo.length });
    }
  }
  const finalState = useRef<RunnerState | null>(null);
  const [calSaving, setCalSaving] = useState(false);
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  function labelRep(idx: number, l: RepLabel | "skip") {
    setLabels((cur) => ({ ...cur, [idx]: l }));
    setLastRepIdx(null);
  }

  async function begin(withReference = false, withArmRef = false) {
    setSaved(null); setFeeling(null); setState(null); setSummary(null); setLiveMatch(null);
    setVerdictShown(null); setLabels({}); setLastRepIdx(null); setCalResult(null); setCalSaving(false); finalState.current = null;
    // The patient's personal model for this exercise and side, if the therapist has trained one (cached for offline).
    pmodel.current = null; setModelVersion(null);
    if (!calibrating && subjectId) {
      void loadModel(subjectId, def.id, side).then((m) => { pmodel.current = m; setModelVersion(m?.version ?? null); });
    }
    anchor.current = null;
    framingAssist.reset();
    if (withArmRef) armRefRec.current = { values: [], t0: 0 };
    if (withReference) { refRec.current = { rec: new ReferenceRecorder(), takeStart: 0, lastT: 0, pauseUntil: 0, failures: 0 }; setRefTake(0); }
    flushSync(() => setPhase(withReference ? "ref" : withArmRef ? "ref_arm" : "framing")); // the stage must be displayed before it can go fullscreen
    // Requested inside the tap (browsers require a gesture) but not awaited: some browsers never settle the promise.
    void enterFullscreen(stageRef.current);
    say(withArmRef ? t("armRef.instruction", { side: t(`side.${otherSide(side)}`) }) : withReference ? t("ref.instruction", { side: t(`side.${otherSide(side)}`) })
      : t(framing === "close_up" ? "ex.framing.close" : "ex.framing.body"));
    await camera.start();
  }
  // Start inference once the camera is live (and again after a camera restart).
  useEffect(() => {
    if (camera.status === "live" && phaseRef.current !== "setup" && vision.status === "idle") {
      const d = params.get("delegate");
      void vision.start({ delegate: d === "CPU" || d === "GPU" ? d : "GPU", poseVariant: params.get("pose") === "lite" ? "lite" : "full" });
    }
  }, [camera.status, vision, params]);

  function finish() {
    if (phaseRef.current === "run") { if (calibrating) finalState.current = state; else void save(state); }
    vision.stop(); camera.stop(); tts.cancel();
    void exitFullscreen();
    if (phaseRef.current === "done" || phaseRef.current === "run") setPhase("done");
    else setPhase("setup");
  }

  // Voice commands during the stage.
  useEffect(() => {
    if (!prefs.voiceCommands || phase === "setup" || !voiceSupported()) return;
    const handle = (cmd: Command) => {
      if (cmd === "stop") finish();
      else if (cmd === "repeat") tts.speak(lastSpoken.current, lang);
      else if (cmd === "help") say(t("voice.helpSpoken"));
      else if (cmd === "start" && phaseRef.current === "framing") startCalibration();
      else if (cmd === "next") { say(t("voice.next")); finish(); navigate("home"); }
    };
    const l = listen(lang, { onHeard: (txt) => setHeard(txt), onCommand: handle, onError: () => setHeard(null) });
    return () => l.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.voiceCommands, phase === "setup", lang]);

  const progress = Math.max(0, Math.min(1, state?.progress ?? 0));
  const onStage = phase !== "setup" && phase !== "done";
  const gameFor = def.id === "open_hand" || def.id === "finger_spread" ? "bloom" : def.module === "hand" ? "catch" : null;

  if (phase === "done") {
    const reps = summary?.reps ?? state?.reps ?? 0;
    return (
      <Page title={calibrating ? t("pm.calDone") : t("ex.doneTitle")} lead={t("ex.done", { reps })}
        primary={gameFor
          ? <LinkButton variant="primary" block icon={Gamepad2} href={href("games", {}, { g: gameFor, side })}>{t("ex.playGame")}</LinkButton>
          : <Button variant="primary" block icon={Play} onClick={() => { setPhase("setup"); }}>{t("ex.again")}</Button>}
        secondary={<Button block onClick={() => navigate("home")}>{t("ex.toHome")}</Button>}>
        {saved === "queued" && !calibrating && <Banner tone="ok" live>{t("ex.savedQueued")}</Banner>}
        {calibrating && (
          <Card title={t("pm.calTitle")} tone="soft">
            <p>{t("pm.calLabelled", { n: Object.values(labels).filter((l) => l !== "skip").length })}</p>
            {!calSaving && (rec.current?.reps ?? []).filter((x) => x.outcome !== "aborted" && labels[x.idx] === undefined).map((x) => (
              <div key={x.idx} className="cal-unlabelled" role="group" aria-label={t("pm.labelThis", { n: x.idx + 1 })} data-testid="cal-unlabelled">
                <span>{t("pm.labelThis", { n: x.idx + 1 })}</span>
                <span className="actions-inline">
                  <Button onClick={() => labelRep(x.idx, "complete")}>{t("label.complete")}</Button>
                  <Button onClick={() => labelRep(x.idx, "incomplete")}>{t("label.incomplete")}</Button>
                  <Button onClick={() => labelRep(x.idx, "compensation")}>{t("label.compensation")}</Button>
                  <Button onClick={() => labelRep(x.idx, "skip")}>{t("pm.skip")}</Button>
                </span>
              </div>
            ))}
            {!calSaving && (
              <Button variant="primary" block onClick={() => { setCalSaving(true); void save(finalState.current); }} data-testid="cal-save">{t("pm.saveTrain")}</Button>
            )}
            {calSaving && calResult === null && <p role="status">{t("pm.training")}</p>}
            {calResult && "version" in calResult && (
              <Banner tone="ok" live title={t("pm.saved", { v: calResult.version })}>
                <span data-testid="cal-result" data-version={calResult.version}>{t("pm.savedBody", {
                  n: calResult.metrics.n,
                  acc: calResult.metrics.loo_accuracy === null ? "—" : fmt.percent(calResult.metrics.loo_accuracy),
                  abst: calResult.metrics.loo_abstain_rate === null ? "—" : fmt.percent(calResult.metrics.loo_abstain_rate),
                })}</span>
              </Banner>
            )}
            {calResult && "error" in calResult && <Banner tone={calResult.error === "pm.needMore" ? "info" : "error"} live>{t(calResult.error as "pm.needMore", { n: calResult.labelled })}</Banner>}
            {subjectId && <LinkButton block href={href("patient", { id: subjectId })}>{t("pm.toPatient")}</LinkButton>}
          </Card>
        )}
        {!calibrating && modelVersion !== null && <p className="muted">{t("pm.usedModel", { v: modelVersion })}</p>}
        {saved === "local_only" && <Banner tone="info" live>{t(user ? "ex.savedLocalNoConsent" : "ex.savedLocalGuest")}</Banner>}
        {summary && (
          <Card title={t("sum.title")}>
            {summary.matchFive && (
              <HandDiagram fill={summary.matchFive} lang={lang} label={t("sum.match", { pct: fmt.percent(summary.match) })} />
            )}
            <div className="stats">
              <Stat label={t("sum.reps")} value={fmt.number(summary.reps)} hint={summary.partials ? t("sum.partials", { count: summary.partials }) : undefined} />
              {summary.smooth && <Stat label={t("sum.movement")} value={t(`sum.smooth.${summary.smooth}`)} />}
              {summary.steady && <Stat label={t("sum.steadiness")} value={t(`sum.steady.${summary.steady}`)} />}
              {def.id === "pinch_hold" && Number.isFinite(summary.holdMs) && <Stat label={t("sum.hold")} value={t("sum.seconds", { s: fmt.number(summary.holdMs / 1000, 1) })} />}
              {symmetryShown !== null && <Stat label={t("sum.symmetry")} value={fmt.percent(Math.min(symmetryShown, 1.5))} hint={t("sum.symmetryHint")} />}
              {def.id === "finger_tapping" && Number.isFinite(summary.tapRate) && <Stat label={t("sum.tapRate")} value={t("sum.perSecond", { n: fmt.number(summary.tapRate, 1) })} />}
            </div>
            <p className="muted">{t("sum.note")}</p>
          </Card>
        )}
        <ChoiceGroup legend={t("ex.feeling")} value={feeling} columns={1} onChange={(v) => {
          setFeeling(v);
          if (v >= 7) say(t("ex.feelingHigh"));
          if (user?.role === "patient" && consents.cloud_sync) {
            void enqueue(user.id, { symptom_checks: [{ id: crypto.randomUUID(), context: "post_session", pain: v, recorded_at: new Date().toISOString(),
              session_id: rec.current?.sessionId ?? null }] });
          }
        }} options={[
          { value: 0, label: t("ex.feeling.none") }, { value: 3, label: t("ex.feeling.some") }, { value: 7, label: t("ex.feeling.high") },
        ]} />
        {feeling !== null && feeling >= 7 && <Banner tone="warning" title={t("ex.feelingHighTitle")}>{t("ex.feelingHigh")}</Banner>}
        {gameFor && <Button block icon={Play} onClick={() => setPhase("setup")}>{t("ex.again")}</Button>}
      </Page>
    );
  }

  return (
    <>
      {phase === "setup" && (
        <Page title={calibrating ? t("pm.calTitle") : t("ex.title")} lead={L(def.instruction)}
          primary={<Button variant="primary" block icon={Play} disabled={def.requiresCaregiver && !caregiverOk} onClick={() => void begin()}>{t("ex.start")}</Button>}
          secondary={<Button block onClick={() => navigate("home")}>{t("common.back")}</Button>}>
          {calibrating && <Banner tone="info" title={t("pm.calTitle")}>{t("pm.calIntro", { n: target })}</Banner>}
          {!calibrating && advice.light && <Banner tone="info" title={t("journal.lightTitle")}>{t("journal.lighterHere", { n: target, full: def.defaultSets.reps })}</Banner>}
          {calibrating && !subjectId && <Banner tone="error">{t("pm.noPatient")}</Banner>}
          <ChoiceGroup legend={t("ex.chooseHand")} value={exId} onChange={(v) => { setExId(v); setCaregiverOk(false); }}
            options={EXERCISES.filter((e) => e.module === "hand").map((e) => ({ value: e.id, label: L(e.title) }))} />
          <ChoiceGroup legend={t("ex.chooseArm")} value={exId} onChange={(v) => { setExId(v); setCaregiverOk(false); }}
            options={EXERCISES.filter((e) => e.module !== "hand").map((e) => ({ value: e.id, label: L(e.title) }))} />
          <ChoiceGroup legend={t("ex.side")} hint={t("ex.sideHint")} value={side} onChange={(v) => setSide(v)}
            options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
          {bothFramings && (
            <ChoiceGroup legend={t("ex.framingChoice")} value={framing} onChange={setFramingChoice} options={[
              { value: "close_up", label: t("ex.framingClose"), description: t("ex.framing.close") },
              { value: "upper_body", label: t("ex.framingBody"), description: t("ex.framing.body") },
            ]} />
          )}
          {def.bestView === "side" && framing === "upper_body" && <Banner tone="info" title={t("ex.sideViewTitle")}>{t("ex.sideView")}</Banner>}
          {def.requiresCaregiver && (
            <Banner tone="warning" title={t("ex.caregiverTitle")}>
              <Toggle label={t("ex.caregiverConfirm")} description={t("ex.caregiverDesc")} checked={caregiverOk} onChange={setCaregiverOk} />
            </Banner>
          )}
          {def.module !== "hand" && (
            <Card title={t("ex.optionsTitle")} tone="soft">
              {measuresPosture && (
                <Toggle label={t("ex.postureCues")} description={t("ex.postureCuesDesc")} checked={postureCues} onChange={setPostureCues} />
              )}
              <ChoiceGroup legend={t("ex.amplify")} hint={t("ex.amplifyHint")} value={amplify} onChange={setAmplify} options={[
                { value: 1, label: t("ex.amplifyOff") }, { value: 1.5, label: "1,5×" }, { value: 2, label: "2×" },
              ]} />
              {def.signals[framing] && (
                <>
                  <p>{armRef ? t("armRef.have", { side: t(`side.${otherSide(side)}`) }) : t("armRef.why", { side: t(`side.${otherSide(side)}`) })}</p>
                  <Button icon={RefreshCw} onClick={() => void begin(false, true)}>{t(armRef ? "ref.redo" : "armRef.record")}</Button>
                </>
              )}
            </Card>
          )}
          {usesRef && (
            <Card title={t("ref.title")} tone="soft">
              {reference ? (
                <>
                  <p>{t("ref.have", { side: t(`side.${reference.side}`), date: fmt.date(reference.recordedAt) })}</p>
                  <Button icon={RefreshCw} onClick={() => void begin(true)}>{t("ref.redo")}</Button>
                </>
              ) : (
                <>
                  <p>{t("ref.why", { side: t(`side.${otherSide(side)}`) })}</p>
                  <Button icon={Hand} onClick={() => void begin(true)}>{t("ref.record")}</Button>
                </>
              )}
            </Card>
          )}
          <Exemplar exercise={def.id} />
          <Banner tone="warning" title={t("ex.safetyTitle")}>{L(def.safety)}</Banner>
          <Banner tone="info" title={t("ex.setupTitle")}>
            <p><Hand aria-hidden="true" className="inline-icon" /> {t(framing === "close_up" ? "ex.framing.close" : "ex.framing.body")}</p>
            {prefs.voiceCommands && voiceSupported() && <p><Mic aria-hidden="true" className="inline-icon" /> {t("voice.duringExercise")}</p>}
          </Banner>
        </Page>
      )}

      <CameraStage stageRef={stageRef} videoRef={videoRef} canvasRef={canvasRef} camera={camera} hidden={!onStage}
        title={phase === "ref" ? t("ref.title") : phase === "ref_arm" ? t("armRef.title") : L(def.title)}
        badge={[autocal ? t("ex.demoBadge") : null, amplify > 1 ? t("ex.amplifyBadge", { x: String(amplify).replace(".", lang === "id" ? "," : ".") }) : null]
          .filter(Boolean).join(" · ") || undefined} onExit={finish}
        exitLabel={phase === "run" ? t("ex.stop") : t("common.back")}
        extraError={vision.error === "model_load_failed" ? t("cam.model_load_failed") : null}
        hud={<div className="stage-hud" data-testid="hud" data-fps={vision.stats.fps} data-infer={vision.stats.inferMs}
          data-delegate={vision.stats.delegate ?? ""}>{vision.stats.fps} FPS · {vision.stats.inferMs} ms · {vision.stats.delegate}</div>}>
        {vision.status === "starting" && <div className="stage-center" role="status">{t("ex.loadingAi")}</div>}
        {phase === "ref" && vision.status === "running" && (
          <div className="stage-center" aria-live="polite">
            <p className="stage-big">{t("ref.instruction", { side: t(`side.${otherSide(side)}`) })}</p>
            <p>{t("ref.take", { n: Math.min(refTake + 1, REF_TAKES), total: REF_TAKES })}</p>
            <p className="stage-huge">{calLeft}</p>
          </div>
        )}
        {phase === "ref_arm" && vision.status === "running" && (
          <div className="stage-center" aria-live="polite">
            <p className="stage-big">{t("armRef.instruction", { side: t(`side.${otherSide(side)}`) })}</p>
            <p className="stage-huge">{calLeft}</p>
          </div>
        )}
        {phase === "framing" && vision.status === "running" && (
          <div className="stage-framing" aria-live="polite">
            <div className={`stage-silhouette ${framing}`} aria-hidden="true" />
            <p className="stage-cue">{framingAssist.hint ? t(`quality.${framingAssist.hint}`) : t("ex.framing.hold")}</p>
            <button type="button" className="stage-chip stage-chip-big" onClick={() => { anchor.current?.finish(); startCalibration(); }}>{t("ex.framing.ready")}</button>
          </div>
        )}
        {(phase === "cal_rest" || phase === "cal_target") && vision.status === "running" && (
          <div className="stage-center" aria-live="polite">
            <p className="stage-big">{autocal ? t("ex.autocal") : t(phase === "cal_rest" ? "ex.calRest" : "ex.calTarget")}</p>
            <p className="stage-huge">{calLeft}</p>
          </div>
        )}
        {phase === "run" && state && (
          <>
            <div className="stage-counter" aria-live="polite" data-testid="rep-count">
              <span className="stage-huge">{state.reps}</span><span>/ {target}</span>
            </div>
            {calibrating && lastRepIdx !== null && (
              <div className="stage-labeller" role="group" aria-label={t("pm.labelThis", { n: lastRepIdx + 1 })} data-testid="labeller">
                <p className="stage-big">{t("pm.labelThis", { n: lastRepIdx + 1 })}</p>
                <div className="stage-labeller-row">
                  <button type="button" className="stage-chip stage-chip-big tone-ok" onClick={() => labelRep(lastRepIdx, "complete")}>{t("label.complete")}</button>
                  <button type="button" className="stage-chip stage-chip-big" onClick={() => labelRep(lastRepIdx, "incomplete")}>{t("label.incomplete")}</button>
                  <button type="button" className="stage-chip stage-chip-big" onClick={() => labelRep(lastRepIdx, "compensation")}>{t("label.compensation")}</button>
                  <button type="button" className="stage-chip" onClick={() => labelRep(lastRepIdx, "skip")}>{t("pm.skip")}</button>
                </div>
              </div>
            )}
            {!calibrating && verdictShown && (
              <p className={`stage-verdict verdict-${verdictShown}`} aria-live="polite" data-testid="verdict" data-verdict={verdictShown}>
                {t(`pm.verdict.${verdictShown}`)}
              </p>
            )}
            {usesRef && reference && liveMatch && (
              <HandDiagram onStage fill={liveMatch} lang={lang} mirrored={side === "left"} label={t("ref.live")} />
            )}
            {def.id === "thumb_opposition" && (
              <HandDiagram onStage fill={touched} goal={0.99} lang={lang} mirrored={side === "left"} highlight={thumbTarget}
                label={t("ex.thumbTarget", { finger: t(FINGER_KEYS[thumbTarget]) })} />
            )}
            <div className="stage-bottom">
              <div className="stage-progress" role="progressbar" aria-label={t("ex.progress")} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}>
                <div style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="stage-cue" aria-live="polite">
                {compCue ? t(`comp.${compCue}`) : state.quality.ok ? (state.cue ? L(state.cue) : "") : t(`quality.${state.quality.issue ?? "no_hand"}`)}
              </p>
            </div>
          </>
        )}
        {heard && <p className="stage-heard" aria-live="polite">{t("voice.heard", { text: heard })}</p>}
      </CameraStage>
    </>
  );
}
