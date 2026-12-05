/**
 * M13 phone-as-sensor mode: strap the phone to the forearm (or upper arm); its orientation counts repetitions and
 * estimates the range in degrees when no camera angle works. iOS asks for motion permission on a tap. On devices without
 * a motion sensor (most laptops) the screen says so plainly.
 */
import { MOTION_MOVES, MotionReps, tiltFromOrientation, type MotionMove, type Side } from "@regain/vision";
import { Play, Smartphone, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth, useT } from "../app/context";
import { tts } from "../audio/tts";
import { Banner, Button, Card, ChoiceGroup, Page, Stat } from "../components/ui";
import { enqueue } from "../offline/outbox";

type Phase = "setup" | "rest" | "run" | "done" | "unsupported" | "denied";
const REST_MS = 2500;

export function SensorScreen() {
  const { t, lang } = useT();
  const { user, patient, consents } = useAuth();
  const [move, setMove] = useState<MotionMove>("elbow_flex");
  const [side, setSide] = useState<Side>(patient?.profile.affected_side === "left" ? "left" : "right");
  const [phase, setPhase] = useState<Phase>("setup");
  const [angle, setAngle] = useState(0);
  const [reps, setReps] = useState(0);
  const [rom, setRom] = useState(0);
  const [saved, setSaved] = useState<boolean | null>(null);
  const eng = useRef<MotionReps | null>(null);
  const phaseRef = useRef<Phase>("setup");
  const t0 = useRef(0);
  const startedAt = useRef(new Date());
  const go = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  const def = MOTION_MOVES.find((m) => m.id === move)!;

  useEffect(() => {
    if (phase !== "rest" && phase !== "run") return;
    const on = (e: DeviceOrientationEvent) => {
      const a = tiltFromOrientation(e, def.axis);
      if (!Number.isFinite(a) || !eng.current) return;
      const now = performance.now();
      if (phaseRef.current === "rest") {
        eng.current.addRest(a);
        if (now - t0.current >= REST_MS && eng.current.finishRest()) { go("run"); tts.speak(t("sensor.go"), lang); }
        return;
      }
      const s = eng.current.push(a, now);
      setAngle(Math.round(s.fromRest)); setRom(s.romDeg);
      if (s.event === "rep") { setReps(s.reps); tts.speak(String(s.reps), lang); }
    };
    window.addEventListener("deviceorientation", on);
    return () => window.removeEventListener("deviceorientation", on);
  }, [phase, def.axis, lang, t]);

  async function start() {
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (!DOE) { go("unsupported"); return; }
    // iOS asks for permission on a tap. Some desktop browsers expose the same call and answer "denied" simply because
    // there is no sensor, so keep listening and decide from whether readings arrive.
    let refused = false;
    if (typeof DOE.requestPermission === "function") {
      // Only iOS really gates the sensor behind this permission; elsewhere "denied" just means there is no sensor.
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      try { refused = ios && (await DOE.requestPermission()) !== "granted"; } catch { refused = ios; }
    }
    eng.current = new MotionReps(def);
    setReps(0); setRom(0); setAngle(0); setSaved(null);
    startedAt.current = new Date();
    t0.current = performance.now();
    go("rest");
    tts.speak(t("sensor.rest"), lang);
    // No reading at all after a few seconds: the device has no motion sensor (laptops), say so instead of waiting.
    setTimeout(() => { if (phaseRef.current === "rest" && eng.current && !eng.current.calibrated) go(refused ? "denied" : "unsupported"); }, REST_MS + 3500);
  }

  async function finish() {
    go("done");
    const canSync = user?.role === "patient" && consents.cloud_sync === true;
    if (canSync && user && reps > 0) {
      const t1 = new Date(), id = crypto.randomUUID(), slug = `phone_${move}`;
      await enqueue(user.id, { sessions: [{ id, started_at: startedAt.current.toISOString(), ended_at: t1.toISOString(), client_updated_at: t1.toISOString(),
        device: { app_version: "web" }, model_versions: { exercise: `${slug}@${def.version}` },
        attempts: [{ id: crypto.randomUUID(), exercise_slug: slug, exercise_version: def.version, side, framing: null,
          started_at: startedAt.current.toISOString(), ended_at: t1.toISOString(), reps_completed: reps, reps_partial: 0, reps_aborted: 0,
          summary: { rom_deg: rom, placement: def.placement },
          reps: [{ id: crypto.randomUUID(), idx: 0, outcome: "rep", started_ms: 0, ended_ms: Math.max(0, +t1 - +startedAt.current), features: { reps, rom_deg: rom } }] }] }] }, id).catch(() => undefined);
    }
    setSaved(canSync && reps > 0);
  }

  return (
    <Page title={t("sensor.title")} lead={t("sensor.lead")}
      primary={phase === "run" || phase === "rest"
        ? <Button variant="primary" block icon={Square} onClick={() => void finish()}>{t("sensor.finish")}</Button>
        : <Button variant="primary" block icon={Play} onClick={() => void start()}>{t("sensor.start")}</Button>}>
      {(phase === "setup" || phase === "done" || phase === "unsupported" || phase === "denied") && (
        <>
          <ChoiceGroup legend={t("sensor.move")} value={move} onChange={setMove} options={MOTION_MOVES.map((m) => ({
            value: m.id, label: t(`sensor.move.${m.id}`), description: t(m.placement === "forearm" ? "sensor.onForearm" : "sensor.onUpperArm"),
          }))} />
          <ChoiceGroup legend={t("ex.side")} value={side} onChange={setSide} options={[{ value: "left", label: t("side.left") }, { value: "right", label: t("side.right") }]} />
          <Card title={t("sensor.howTitle")} tone="soft"><p><Smartphone aria-hidden="true" className="inline-icon" /> {t("sensor.how")}</p></Card>
        </>
      )}
      {phase === "unsupported" && <Banner tone="info" live>{t("sensor.unsupported")}</Banner>}
      {phase === "denied" && <Banner tone="warning" live>{t("sensor.denied")}</Banner>}
      {phase === "rest" && <Banner tone="info" live>{t("sensor.rest")}</Banner>}
      {(phase === "run" || phase === "done") && (
        <div className="stats" data-testid="sensor-stats" data-reps={reps}>
          <Stat label={t("sensor.reps")} value={String(reps)} />
          <Stat label={t("sensor.angle")} value={`${angle}°`} />
          <Stat label={t("sensor.rom")} value={`${rom}°`} hint={t("sensor.romHint")} />
        </div>
      )}
      {phase === "done" && saved === true && <Banner tone="ok" live>{t("ex.savedQueued")}</Banner>}
      <Banner tone="warning">{t("sensor.safety")}</Banner>
    </Page>
  );
}
