/**
 * BE-FAST self-check (M9, Block 15, `#/cek-befast`): face (one smile), arms (both raised for 10 s, drift), speech (say
 * a sentence; the person or a companion judges the recording), then balance, eyes and sudden severe headache as
 * questions. Any concerning finding → the escalation path (Emergency in stop mode). The other outcome never reassures:
 * "this check did not find a clear sign; it cannot rule a stroke out; if anything is sudden or you are unsure, call 119".
 * Camera and microphone stay on the device. Rules and thresholds: packages/vision/src/befast.ts, ADR-0019.
 */
import {
  ArmDriftTracker, combineItem, faceFeatures, faceQuality, judgeFaceSmile, summariseCapture,
  type ArmResult, type ArmState, type FaceFeatures, type FaceItem, type Frame, type HumanAnswer, type ItemResult,
} from "@regain/vision";
import { Mic, Phone, Play, Smile, Square } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAuth, usePrefs, useT } from "../app/context";
import { href, navigate } from "../app/router";
import { tts } from "../audio/tts";
import { CameraStage } from "../camera/CameraStage";
import { enterFullscreen, exitFullscreen } from "../camera/fullscreen";
import { useCamera } from "../camera/useCamera";
import { Banner, Button, Card, LinkButton, Page } from "../components/ui";
import { enqueue } from "../offline/outbox";
import { escalate } from "../safety/SafetyUi";
import { useRecorder, type Recording } from "../speech/useRecorder";
import { useVision } from "../vision/useVision";
import { loadFaceBaseline } from "./Face";

type Step = "intro" | "face" | "arm" | "ask_face" | "ask_arm" | "speech" | "q_B" | "q_E" | "q_H" | "result";
type Letter = "F" | "A" | "S" | "B" | "E" | "H";
const FACE_TIMEOUT_MS = 15_000;
const SMILE_MIN = 0.35;      // mean mouthSmile blendshape that counts as "smiling"
const SMILE_FRAMES = 12;
const ORDER: Letter[] = ["F", "A", "S", "B", "E", "H"];

export function BeFastScreen() {
  const { t, lang } = useT();
  const { prefs, update } = usePrefs();
  const { user, patient, consents } = useAuth();
  const impairments = useMemo(() => new Set(user?.role === "patient" ? patient?.profile.impairments ?? [] : []), [user, patient]);
  const [step, setStepState] = useState<Step>("intro");
  const stepRef = useRef<Step>("intro");
  const setStep = (s: Step) => { stepRef.current = s; setStepState(s); };
  const [items, setItems] = useState<Partial<Record<Letter, ItemResult>>>({});
  const [face, setFace] = useState<FaceItem | null>(null);
  const [arm, setArm] = useState<ArmResult | null>(null);
  const [armState, setArmState] = useState<ArmState | null>(null);
  const [faceHint, setFaceHint] = useState<string | null>(null);
  const [faceProgress, setFaceProgress] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef, { preferredId: prefs.cameraId, onDeviceChosen: (id) => id !== prefs.cameraId && update({ cameraId: id }) });
  const faceRun = useRef<{ t0: number; frames: FaceFeatures[] }>({ t0: NaN, frames: [] });
  const armRun = useRef<ArmDriftTracker | null>(null);
  const say = useCallback((s: string) => tts.speak(s, lang), [lang]);
  const rec = useRecorder();
  const [recording, setRecording] = useState<Recording | null>(null);
  const [noVoice, setNoVoice] = useState(false);
  useEffect(() => () => tts.cancel(), []);

  const setItem = (l: Letter, r: ItemResult) => setItems((x) => ({ ...x, [l]: r }));

  // ---- Camera part (face, then arms) --------------------------------------------------------------------------
  const finishFace = useCallback((capture: FaceItem) => {
    setFace(capture);
    armRun.current = new ArmDriftTracker();
    setArmState(null);
    setStep("arm");
    say(t("bf.arm.cue"));
  }, [say, t]);
  const finishArm = useCallback((r: ArmResult) => {
    setArm(r);
    camera.stop(); tts.cancel(); void exitFullscreen();
    setStep("ask_face");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFrame = useCallback((f: Frame) => {
    const s = stepRef.current;
    if (s === "face") {
      const run = faceRun.current;
      if (!Number.isFinite(run.t0)) run.t0 = f.tMs;
      const issue = faceQuality({ face: f.face ?? null });
      setFaceHint(issue ? t(`face.quality.${issue}` as "face.quality.no_face") : null);
      const b = f.face?.blend;
      const smiling = b ? ((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2 >= SMILE_MIN : false;
      if (!issue && f.face && smiling) {
        run.frames.push(faceFeatures(f.face.points, f.face.aspect, f.face.blend));
        setFaceProgress(run.frames.length / SMILE_FRAMES);
      }
      if (run.frames.length >= SMILE_FRAMES) finishFace(judgeFaceSmile(summariseCapture(run.frames), loadFaceBaseline()));
      else if (f.tMs - run.t0 > FACE_TIMEOUT_MS) finishFace(judgeFaceSmile(null));
    } else if (s === "arm" && armRun.current) {
      const st = armRun.current.push(f);
      setArmState(st);
      if (st.phase === "done") finishArm(armRun.current.result());
    }
  }, [finishFace, finishArm, t]);
  const vision = useVision(videoRef, useMemo(() => ["face", "pose"] as ("face" | "pose")[], []), onFrame);
  useEffect(() => {
    if (camera.status === "live" && (stepRef.current === "face" || stepRef.current === "arm") && vision.status === "idle") void vision.start({ delegate: "GPU" });
  }, [camera.status, vision]);
  useEffect(() => { if (step !== "face" && step !== "arm") vision.stop(); }, [step, vision]);

  async function startCamera() {
    faceRun.current = { t0: NaN, frames: [] };
    setItems({}); setFace(null); setArm(null); setRecording(null); setNoVoice(false); setFaceProgress(0);
    flushSync(() => setStep("face"));
    void enterFullscreen(stageRef.current);
    say(t("bf.face.cue"));
    await camera.start();
  }
  function skipCameraStep() {
    if (stepRef.current === "face") finishFace(judgeFaceSmile(null));
    else if (stepRef.current === "arm") finishArm(armRun.current?.result() ?? { result: "not_measured", drop: null, side: null, reason: null });
  }
  function stopCheck() {
    vision.stop(); camera.stop(); tts.cancel(); void exitFullscreen();
    setStep("intro");
  }

  // ---- Combining automation with what the person knows ---------------------------------------------------------
  const faceAuto = face?.result ?? "not_measured";
  const armAuto = arm?.result ?? "not_measured";
  // After the camera: decide face and arm, asking only when needed.
  useEffect(() => {
    if (step === "ask_face") {
      const c = combineItem(faceAuto, impairments.has("face"), null);
      if (c !== "ask") { setItem("F", c); setStep("ask_arm"); }
    } else if (step === "ask_arm") {
      const c = combineItem(armAuto, impairments.has("upper_limb") || impairments.has("hand"), null);
      if (c !== "ask") { setItem("A", c); setStep("speech"); }
    }
  }, [step, faceAuto, armAuto, impairments]);

  function answer(l: Letter, a: HumanAnswer, next: Step) {
    const auto = l === "F" ? faceAuto : l === "A" ? armAuto : "not_measured";
    const known = l === "F" ? impairments.has("face") : l === "A" ? impairments.has("upper_limb") || impairments.has("hand") : false;
    const r = l === "F" || l === "A" ? combineItem(auto, known, a) : a === "no" ? "not_seen" : "concerning";
    const all = { ...items, [l]: r === "ask" ? "concerning" : r };
    setItems(all);
    if (next === "result") finish(all);
    else setStep(next);
  }

  function finish(all: Partial<Record<Letter, ItemResult>>) {
    const positive = ORDER.filter((l) => all[l] === "concerning");
    if (user?.role === "patient" && consents.cloud_sync) {
      void enqueue(user.id, { assessments: [{ id: crypto.randomUUID(), kind: "befast", recorded_at: new Date().toISOString(), data: {
        source: "self_check", positive, items: all,
        face: face ? { basis: face.basis, mouth_v: face.value.mouth_v ?? null } : null,
        arm: arm ? { reason: arm.reason, side: arm.side, drop: arm.drop } : null,
      } }] });
    }
    if (positive.length) {
      say(t("bf.spokenFound"));
      escalate([], "befast", positive.filter((l) => l !== "H"));
      return;
    }
    setStep("result");
  }

  async function recordSpeech() {
    setNoVoice(false);
    const r = await rec.record({ maxSec: 10, stopSilenceSec: 1.5 });
    if (!r) return;
    setRecording(r);
    setNoVoice(r.noSpeech);
  }

  // ---- Screens ---------------------------------------------------------------------------------------------------
  const onStage = step === "face" || step === "arm";
  const yesNoUnsure = (l: Letter, next: Step) => (
    <div className="actions">
      <Button variant="danger" onClick={() => answer(l, "yes", next)} data-testid="bf-yes">{t("bf.q.yes")}</Button>
      <Button onClick={() => answer(l, "unsure", next)} data-testid="bf-unsure">{t("bf.q.unsure")}</Button>
      <Button variant="primary" onClick={() => answer(l, "no", next)} data-testid="bf-no">{t("bf.q.no")}</Button>
    </div>
  );
  const call119 = <a className="btn btn-danger btn-block btn-call" href="tel:119"><Phone aria-hidden="true" className="btn-icon" /><span>{t("sos.call")}</span></a>;
  const totalSteps = 6;
  const stepNo: Partial<Record<Step, number>> = { face: 1, arm: 2, ask_face: 1, ask_arm: 2, speech: 3, q_B: 4, q_E: 5, q_H: 6 };

  let page: React.ReactNode = null;
  if (step === "intro") {
    page = (
      <Page title={t("bf.title")} lead={t("bf.lead")}
        primary={<Button variant="primary" block icon={Play} onClick={() => void startCamera()} data-testid="bf-start">{t("bf.start")}</Button>}
        secondary={<LinkButton block href={href("emergency")}>{t("sc.toEmergency")}</LinkButton>}>
        <Banner tone="error" title={t("bf.dontWait")}>{call119}</Banner>
        <p>{t("bf.notDiagnosis")}</p>
        <p className="muted">{t("bf.privacy")}</p>
      </Page>
    );
  } else if (step === "ask_face" && combineItem(faceAuto, impairments.has("face"), null) === "ask") {
    page = (
      <Page title={t("bf.face.title")} step={t("bf.step", { n: 1, total: totalSteps })}>
        {faceAuto === "not_measured" && <Banner tone="info">{t("bf.ask.notMeasured")}</Banner>}
        <p className="sc-q-text">{t(faceAuto === "concerning" ? "bf.ask.faceWorse" : "bf.ask.face")}</p>
        {yesNoUnsure("F", "ask_arm")}
        {call119}
      </Page>
    );
  } else if (step === "ask_arm" && combineItem(armAuto, impairments.has("upper_limb") || impairments.has("hand"), null) === "ask") {
    page = (
      <Page title={t("bf.arm.title")} step={t("bf.step", { n: 2, total: totalSteps })}>
        {armAuto === "not_measured" && <Banner tone="info">{t("bf.ask.notMeasured")}</Banner>}
        <p className="sc-q-text">{armAuto === "concerning" && arm?.side ? t("bf.ask.armWorse", { side: t(`side.${arm.side}`).toLowerCase() }) : t("bf.ask.arm")}</p>
        {yesNoUnsure("A", "speech")}
        {call119}
      </Page>
    );
  } else if (step === "speech") {
    page = (
      <Page title={t("bf.speech.title")} step={t("bf.step", { n: 3, total: totalSteps })}>
        <p>{t("bf.speech.cue")}</p>
        <p className="sc-q-text" lang={lang}>“{t("bf.speech.sentence")}”</p>
        <div className="actions">
          {rec.status === "recording"
            ? <Button variant="primary" icon={Square} onClick={rec.stop}>{t("bf.speech.stop")}</Button>
            : <Button variant="primary" icon={Mic} busy={rec.status === "countdown"} onClick={() => void recordSpeech()} data-testid="bf-record">{t("bf.speech.record")}</Button>}
          <Button variant="danger" onClick={() => answer("S", "yes", "q_B")} data-testid="bf-cannot">{t("bf.speech.cannot")}</Button>
        </div>
        {rec.error && <Banner tone="warning">{t(`mic.${rec.error}` as "mic.denied")}</Banner>}
        {noVoice && <Banner tone="info">{t("bf.speech.noVoice")}</Banner>}
        {recording && !noVoice && <audio controls src={recording.blobUrl} aria-label={t("bf.speech.play")} />}
        {(recording || rec.error) && (
          <>
            <p className="sc-q-text">{t("bf.speech.q")}</p>
            {yesNoUnsure("S", "q_B")}
          </>
        )}
      </Page>
    );
  } else if (step === "q_B" || step === "q_E" || step === "q_H") {
    const l = step.slice(2) as "B" | "E" | "H";
    const next: Step = l === "B" ? "q_E" : l === "E" ? "q_H" : "result";
    page = (
      <Page title={t(`bf.item.${l}`)} step={t("bf.step", { n: stepNo[step]!, total: totalSteps })}>
        <p className="sc-q-text" data-testid="bf-question">{t(l === "B" ? "bf.q.balance" : l === "E" ? "bf.q.eyes" : "bf.q.headache")}</p>
        {yesNoUnsure(l, next)}
      </Page>
    );
  } else if (step === "result") {
    page = (
      <Page title={t("bf.none.title")} primary={<Button variant="primary" block onClick={() => navigate("home")}>{t("bf.done")}</Button>}
        secondary={<Button block onClick={() => setStep("intro")}>{t("bf.none.again")}</Button>}>
        <Banner tone="warning" title={t("bf.none.title")} live><p data-testid="bf-none">{t("bf.none.body")}</p></Banner>
        {call119}
        <Card>
          <ul className="bf-result">
            {ORDER.map((l) => (
              <li key={l} data-status={items[l] ?? "not_measured"}>
                <span>{t(`bf.item.${l}`)}</span><span>{t(`bf.status.${items[l] ?? "not_measured"}`)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <p className="muted">{t("bf.notDiagnosis")}</p>
      </Page>
    );
  }

  return (
    <>
      {page}
      <CameraStage stageRef={stageRef} videoRef={videoRef} camera={camera} hidden={!onStage}
        title={step === "arm" ? t("bf.arm.title") : t("bf.face.title")} onExit={stopCheck} exitLabel={t("bf.stop")}
        extraError={vision.error ? t("cam.model_load_failed") : null}>
        {vision.status === "starting" && <div className="stage-center" role="status">{t("ex.loadingAi")}</div>}
        <div className="stage-bottom" aria-live="polite" data-testid="bf-stage" data-step={step}>
          <p className="stage-cue">{t("bf.step", { n: stepNo[step] ?? 1, total: totalSteps })} · {step === "face"
            ? (faceProgress > 0 ? t("bf.face.capturing") : faceHint ?? t("bf.face.cue"))
            : armState?.phase === "holding" ? t("bf.arm.hold", { s: armState.leftS }) : t("bf.arm.raise")}</p>
          <Button onClick={skipCameraStep} data-testid="bf-skip"><Smile aria-hidden="true" className="inline-icon" /> {t("bf.skip")}</Button>
        </div>
        {step === "arm" && armState?.phase === "holding" && <div className="stage-counter stage-huge" aria-hidden="true">{armState.leftS}</div>}
      </CameraStage>
    </>
  );
}
