/**
 * M13 muscle-sensor game (optional hardware). Connect a sensor (USB serial or Bluetooth) or use the simulator (a
 * recorded stroke-patient signal from MUSED-I). Calibrate rest and best effort, then keep the balloon in the band.
 */
import { Bluetooth, Cable, FlaskConical, Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "../app/context";
import { Banner, Button, Card, ChoiceGroup, Page, Stat } from "../components/ui";
import { Activation, BalloonGame, bleSource, bleSupported, serialSource, serialSupported, simSource, type EmgKind, type EmgSource } from "../emg/emg";
import { MUSED_SIM } from "../emg/musedSim";

type Phase = "setup" | "rest" | "max" | "play" | "error";
const CAL_MS = 4000;

export function EmgScreen() {
  const { t } = useT();
  const [kind, setKind] = useState<EmgKind>("sim");
  const [phase, setPhase] = useState<Phase>("setup");
  const [left, setLeft] = useState(0);
  const [act, setAct] = useState(0);
  const [game, setGame] = useState({ y: 0, stars: 0 });
  const [err, setErr] = useState<string | null>(null);
  const src = useRef<EmgSource | null>(null);
  const cal = useRef(new Activation());
  const g = useRef(new BalloonGame());
  const phaseRef = useRef<Phase>("setup");
  const t0 = useRef(0);
  const go = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  useEffect(() => () => src.current?.stop(), []);

  async function start() {
    setErr(null);
    cal.current = new Activation(); g.current = new BalloonGame(); setGame({ y: 0, stars: 0 });
    // The simulator plays the recording faster during calibration so the demo does not wait for the patient's rest.
    src.current = kind === "sim" ? simSource() : kind === "serial" ? serialSource() : bleSource();
    t0.current = performance.now();
    go("rest");
    try {
      await src.current.start((v, tMs) => {
        const ph = phaseRef.current, el = performance.now() - t0.current;
        if (ph === "rest" || ph === "max") {
          setLeft(Math.max(0, Math.ceil((CAL_MS - el) / 1000)));
          if (ph === "rest") cal.current.addRest(v); else cal.current.addMax(v);
          if (el >= CAL_MS) {
            t0.current = performance.now();
            if (ph === "rest") go("max");
            else {
              cal.current.finish();
              if (kind === "sim") {
                // The recording is not following our "relax / tighten" prompts, so the simulator is calibrated on the
                // whole recording (its quiet and its active parts) instead of on these few seconds.
                const s = [...MUSED_SIM.envelope].sort((x, y) => x - y);
                cal.current.lo = s[Math.floor(0.2 * s.length)]!; cal.current.hi = s[Math.floor(0.9 * s.length)]!;
              }
              go("play");
            }
          }
          return;
        }
        if (ph !== "play") return;
        const a = cal.current.value(v);
        setAct(a);
        const s = g.current.push(a, tMs);
        setGame({ y: s.y, stars: s.stars });
      });
    } catch (e) {
      setErr(String((e as Error)?.name ?? e)); go("error");
    }
  }
  function stop() { src.current?.stop(); go("setup"); }

  const options = [
    { value: "sim" as const, label: t("emg.sim"), description: t("emg.simDesc") },
    ...(serialSupported() ? [{ value: "serial" as const, label: t("emg.serial"), description: t("emg.serialDesc") }] : []),
    ...(bleSupported() ? [{ value: "ble" as const, label: t("emg.ble"), description: t("emg.bleDesc") }] : []),
  ];
  return (
    <Page title={t("emg.title")} lead={t("emg.lead")}
      primary={phase === "setup" || phase === "error"
        ? <Button variant="primary" block icon={kind === "ble" ? Bluetooth : kind === "serial" ? Cable : Play} onClick={() => void start()}>{t("emg.start")}</Button>
        : <Button block icon={Square} onClick={stop}>{t("emg.stop")}</Button>}>
      {(phase === "setup" || phase === "error") && (
        <>
          <ChoiceGroup legend={t("emg.source")} value={kind} onChange={setKind} options={options} />
          {!serialSupported() && !bleSupported() && <Banner tone="info">{t("emg.noHardwareApi")}</Banner>}
          {kind === "sim" && <Banner tone="info" title={t("emg.simTitle")}><FlaskConical aria-hidden="true" className="inline-icon" /> {t("emg.simNote", { source: MUSED_SIM.source })}</Banner>}
          <Banner tone="warning">{t("emg.safety")}</Banner>
        </>
      )}
      {phase === "error" && <Banner tone="error" live>{t("emg.error", { e: err ?? "" })}</Banner>}
      {(phase === "rest" || phase === "max") && (
        <Card title={t(phase === "rest" ? "emg.calRest" : "emg.calMax")}>
          <p className="stage-huge" aria-live="polite" data-testid="emg-cal">{left}</p>
        </Card>
      )}
      {phase === "play" && (
        <Card title={t("emg.playTitle")}>
          <div className="emg-sky" data-testid="emg-game" data-stars={game.stars} role="img" aria-label={t("emg.aria", { pct: Math.round(act * 100), stars: game.stars })}>
            <div className="emg-band" style={{ bottom: `${g.current.band.lo * 100}%`, height: `${(g.current.band.hi - g.current.band.lo) * 100}%` }} />
            <div className="emg-balloon" style={{ bottom: `${Math.min(0.92, game.y) * 100}%` }}>🎈</div>
          </div>
          <div className="stats"><Stat label={t("emg.stars")} value={String(game.stars)} /><Stat label={t("emg.activity")} value={`${Math.round(act * 100)}%`} /></div>
          <p className="muted">{t("emg.howPlay")}</p>
        </Card>
      )}
      <p className="muted">{t("emg.note")}</p>
    </Page>
  );
}
