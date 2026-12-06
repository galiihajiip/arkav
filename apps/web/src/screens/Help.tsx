import { ApiError } from "@regain/api-client";
import { hello } from "../api";
import { Phone } from "lucide-react";
import { useState } from "react";
import { useT } from "../app/context";
import { href } from "../app/router";
import { voiceSupported } from "../audio/voice";
import { permissionFixKey } from "../camera/recovery";
import { Button, Card, LinkButton, Page } from "../components/ui";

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
