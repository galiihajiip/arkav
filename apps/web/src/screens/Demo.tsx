/**
 * Presenter page (Block 17, `#/demo`): the pitch story in under 3 minutes, one tap per step. Each step signs in to the
 * right SYNTHETIC account (demo mode only, `make demo`) and opens the screen. The demo camera switch replaces the
 * webcam with a local example clip when the venue's camera, light or Wi-Fi fails.
 */
import { api, unwrap } from "@regain/api-client";
import { Camera, Play } from "lucide-react";
import { useState } from "react";
import { useAuth, useT } from "../app/context";
import { useDemoEnabled } from "../app/demo";
import { href } from "../app/router";
import { demoCameraOn, setDemoCamera } from "../camera/demoCamera";
import { Banner, Button, Card, Page, Toggle } from "../components/ui";

type Account = "patient" | "patient2" | "caregiver" | "therapist";
interface Step { key: string; account: Account; to: () => Promise<string> | string; seconds: number }

/** The first patient on the signed-in member's list whose name matches (the demo patients are synthetic). */
async function patientPage(name: RegExp): Promise<string> {
  const list = unwrap(await api.GET("/api/v1/patients"));
  const p = list.find((x) => name.test(x.display_name)) ?? list[0];
  return p ? href("patient", { id: p.id }) : href("home");
}

const STEPS: Step[] = [
  { key: "home", account: "patient", to: () => href("home"), seconds: 25 },
  { key: "exercise", account: "patient", to: () => href("exercise", {}, { ex: "open_hand", side: "right", autocal: "1" }), seconds: 45 },
  { key: "progress", account: "patient", to: () => href("progress"), seconds: 15 },
  { key: "family", account: "caregiver", to: () => patientPage(/Budi/), seconds: 20 },
  { key: "triage", account: "therapist", to: () => href("home"), seconds: 15 },
  { key: "personal", account: "therapist", to: () => patientPage(/Budi/), seconds: 30 },
  { key: "emergency", account: "patient", to: () => href("emergency"), seconds: 20 },
];

export function DemoScreen() {
  const { t } = useT();
  const { refresh } = useAuth();
  const enabled = useDemoEnabled();
  const [cam, setCam] = useState(demoCameraOn());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState(false);

  async function open(s: Step) {
    setBusy(s.key); setErr(false);
    try {
      unwrap(await api.POST("/api/v1/demo/login", { body: { account: s.account } }));
      await refresh();
      location.hash = await s.to();
    } catch { setErr(true); } finally { setBusy(null); }
  }

  if (!enabled) {
    return (
      <Page title={t("demo.title")} lead={t("demo.offLead")}>
        <Banner tone="info">{t("demo.off")}</Banner>
      </Page>
    );
  }
  const total = STEPS.reduce((a, s) => a + s.seconds, 0);
  return (
    <Page title={t("demo.title")} lead={t("demo.lead", { min: Math.round(total / 60 * 10) / 10 })}>
      <Banner tone="warning" title={t("demo.syntheticTitle")}>{t("demo.synthetic")}</Banner>
      <Card title={<><Camera aria-hidden="true" className="inline-icon" /> {t("demo.cameraTitle")}</>}>
        <Toggle label={t("demo.camera")} description={t("demo.cameraDesc")} checked={cam}
          onChange={(v) => { setDemoCamera(v); setCam(v); }} />
      </Card>
      {err && <Banner tone="error">{t("demo.loginFailed")}</Banner>}
      <ol className="demo-steps" data-testid="demo-steps">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <h2>{i + 1}. {t(`demo.step.${s.key}` as "demo.step.home")}</h2>
            <p>{t(`demo.say.${s.key}` as "demo.say.home")}</p>
            <p className="muted">{t(`demo.as.${s.account}` as "demo.as.patient")} · ~{s.seconds} {t("demo.seconds")}</p>
            <div><Button variant="primary" icon={Play} busy={busy === s.key} onClick={() => void open(s)} data-testid={`demo-open-${s.key}`}>{t("demo.open")}</Button></div>
          </li>
        ))}
      </ol>
    </Page>
  );
}
