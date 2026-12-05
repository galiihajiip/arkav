import { api, ApiError, unwrap } from "@regain/api-client";
import { hello } from "../api";
import { Clock, Phone, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth, useT } from "../app/context";
import { href } from "../app/router";
import { tts } from "../audio/tts";
import { voiceSupported } from "../audio/voice";
import { permissionFixKey } from "../camera/recovery";
import { Banner, Button, Card, LinkButton, MultiChoice, Page } from "../components/ui";
import { enqueue } from "../offline/outbox";

export function HelpScreen() {
  const { t } = useT();
  const fixes = ["ios", "android", "samsung", "chrome", "edge", "safari_mac", "firefox"] as const;
  return (
    <Page title={t("help.title")} lead={t("help.lead")}
      primary={<LinkButton variant="danger" block icon={Phone} href={href("emergency")}>{t("help.emergency")}</LinkButton>}>
      <Card title={t("help.placeTitle")}>
        <ol className="steps">
          <li>{t("help.place1")}</li><li>{t("help.place2")}</li><li>{t("help.place3")}</li><li>{t("help.place4")}</li>
        </ol>
      </Card>
      <Card title={t("help.permTitle")}>
        <p>{t(permissionFixKey(), { device: t("media.cameraAndMic") })}</p>
        <details className="details">
          <summary>{t("help.otherBrowsers")}</summary>
          {fixes.map((f) => <p key={f}><strong>{t(`browser.${f}`)}</strong>: {t(`media.fix.${f}`, { device: t("media.cameraAndMic") })}</p>)}
        </details>
      </Card>
      <Card title={t("help.voiceTitle")}>
        <p>{voiceSupported() ? t("help.voiceBody") : t("settings.voiceCommandsUnsupported")}</p>
        <ul className="bullets">
          <li>{t("help.voiceStart")}</li><li>{t("help.voiceStop")}</li><li>{t("help.voiceRepeat")}</li><li>{t("help.voiceHelp")}</li>
        </ul>
      </Card>
      <Card title={t("help.offlineTitle")}><p>{t("help.offlineBody")}</p></Card>
      <ConnectionCheck />
      <Card title={t("help.aboutTitle")}><p>{t("common.notMedical")}</p><p>{t("help.privacy")}</p></Card>
    </Page>
  );
}

/** Diagnostics: PWA → API → database round trip, with the reason shown when it fails. */
function ConnectionCheck() {
  const { t, tAny } = useT();
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" | "error"; count?: number; errorKey?: string }>({ kind: "idle" });
  async function check() {
    setState({ kind: "busy" });
    try { const r = await hello(AbortSignal.timeout(8000)); setState({ kind: "ok", count: r.total_pings }); }
    catch (e) { setState({ kind: "error", errorKey: e instanceof ApiError ? e.messageKey : "hello.failed" }); }
  }
  return (
    <Card title={t("hello.title")}>
      <p>{t("hello.body")}</p>
      <Button variant="primary" busy={state.kind === "busy"} onClick={() => void check()}>
        {state.kind === "busy" ? t("hello.checking") : t("hello.button")}
      </Button>
      <p role="status" aria-live="polite" className={state.kind === "ok" ? "status-ok" : state.kind === "error" ? "status-error" : ""}>
        {state.kind === "ok" && t("hello.connected", { count: state.count ?? 0 })}
        {state.kind === "error" && tAny(state.errorKey, "hello.failed")}
      </p>
    </Card>
  );
}

const SIGNS = ["balance", "eyes", "face", "arm", "speech"] as const;
type Sign = (typeof SIGNS)[number];
const ONSET_KEY = "regain.befast.onset";

/** BE-FAST: always one tap away. Calling 119 is the primary action; the checklist helps the caller describe signs. */
export function EmergencyScreen() {
  const { t, lang, fmt } = useT();
  const { user, consents } = useAuth();
  const [signs, setSigns] = useState<Sign[]>([]);
  const [onset, setOnset] = useState<string | null>(() => localStorage.getItem(ONSET_KEY));
  const [sent, setSent] = useState(false);
  // No automatic speech: browsers block speech that does not follow a tap. "Bacakan" reads it aloud.
  useEffect(() => () => tts.cancel(), []);

  async function recordOnset() {
    const now = new Date().toISOString();
    localStorage.setItem(ONSET_KEY, now);
    setOnset(now);
  }
  async function notify() {
    if (user?.role !== "patient" || !consents.cloud_sync) return;
    const body = { assessments: [{ id: crypto.randomUUID(), kind: "befast" as const, recorded_at: new Date().toISOString(),
      data: { positive: signs, onset_at: onset } }] };
    try { unwrap(await api.POST("/api/v1/patients/{patient_id}/sync", { params: { path: { patient_id: user.id } }, body })); }
    catch { await enqueue(user.id, body); } // offline: delivered when back online
    setSent(true);
  }

  return (
    <Page title={t("sos.title")} lead={t("sos.lead")}>
      {/* Calling is the first thing on the page, not the last: no scrolling in an emergency. */}
      <a className="btn btn-danger btn-block btn-call" href="tel:119"><Phone aria-hidden="true" className="btn-icon" /><span>{t("sos.call")}</span></a>
      <Banner tone="warning" title={t("sos.whenTitle")}>{t("sos.when")}</Banner>
      <MultiChoice<Sign> legend={t("sos.checklist")} hint={t("sos.checklistHint")} value={signs} onChange={setSigns} columns={1}
        options={SIGNS.map((s) => ({ value: s, label: <><strong>{t(`sos.${s}.letter`)}</strong> · {t(`sos.${s}`)}</> }))} />
      {signs.length > 0 && <Banner tone="error" title={t("sos.positiveTitle")}>{t("sos.positive")}</Banner>}
      <Card title={t("sos.timeTitle")}>
        <p>{onset ? t("sos.onsetAt", { time: fmt.time(onset), date: fmt.date(onset) }) : t("sos.timeBody")}</p>
        <div className="actions">
          <Button variant="primary" icon={Clock} onClick={() => void recordOnset()}>{t(onset ? "sos.onsetUpdate" : "sos.onsetNow")}</Button>
          <Button icon={Volume2} onClick={() => tts.speak(t("sos.spoken"), lang)}>{t("sos.readAloud")}</Button>
        </div>
      </Card>
      {signs.length > 0 && <a className="btn btn-danger btn-block btn-call" href="tel:119"><Phone aria-hidden="true" className="btn-icon" /><span>{t("sos.call")}</span></a>}
      {user?.role === "patient" && signs.length > 0 && (
        consents.cloud_sync ? (
          sent ? <Banner tone="ok" live>{t("sos.notified")}</Banner>
            : <Button block onClick={() => void notify()}>{t("sos.notify")}</Button>
        ) : <Banner tone="info">{t("sos.noConsent")}</Banner>
      )}
      <p className="muted">{t("common.notMedical")}</p>
    </Page>
  );
}
