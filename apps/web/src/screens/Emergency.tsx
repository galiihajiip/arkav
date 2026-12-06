/**
 * Emergency (M9, Block 15): always one tap away (top bar, camera stage), works offline (everything it needs is in the
 * cached account). Calling 119 is the first thing on the page; then calling the family, the BE-FAST signs with pictures
 * and voice, the onset-time recorder, and a card with what to tell the 119 operator. In "stop" mode (a red flag in a
 * symptom check, a positive self-check) the page opens with a stop banner and records the onset time by itself.
 * It never reassures ("you are fine" does not exist here).
 */
import { api, unwrap } from "@regain/api-client";
import { AlertTriangle, Clock, Eye, Footprints, Hand, MessageCircle, Phone, Smile, Stethoscope, UserRound, Volume2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth, useT } from "../app/context";
import { href, type Route } from "../app/router";
import { tts } from "../audio/tts";
import { Banner, Button, Card, LinkButton, Page } from "../components/ui";
import { enqueue } from "../offline/outbox";
import { useOnline } from "../pwa/pwa";

export const SIGNS = ["balance", "eyes", "face", "arm", "speech"] as const;
export type Sign = (typeof SIGNS)[number];
const LETTER_SIGN: Record<string, Sign> = { B: "balance", E: "eyes", F: "face", A: "arm", S: "speech" };
const ICON = { balance: Footprints, eyes: Eye, face: Smile, arm: Hand, speech: MessageCircle } as const;
export const ONSET_KEY = "regain.befast.onset";
const ONSET_FRESH_MS = 6 * 60 * 60 * 1000;

function telHref(phone: string) { return `tel:${phone.replace(/[^\d+]/g, "")}`; }

export function EmergencyScreen({ route }: { route: Route }) {
  const { t, lang, fmt } = useT();
  const { user, patient, consents } = useAuth();
  const online = useOnline();
  const stop = route.query.get("stop") === "1";
  const flags = (route.query.get("flags") ?? "").split(",").filter(Boolean);
  const initialSigns = useMemo(() => (route.query.get("signs") ?? "").split(",").map((l) => LETTER_SIGN[l]).filter((s): s is Sign => Boolean(s)), [route.query]);
  const [signs, setSigns] = useState<Sign[]>(initialSigns);
  const [onset, setOnset] = useState<string | null>(() => localStorage.getItem(ONSET_KEY));
  const [sent, setSent] = useState(false);
  const [big, setBig] = useState(false);
  const isPatient = user?.role === "patient";
  const em = isPatient ? patient?.profile.emergency ?? null : null;

  useEffect(() => () => tts.cancel(), []);
  // Stop mode: record the onset time now unless a recent one exists (the person can still correct it).
  useEffect(() => {
    if (!stop) return;
    const prev = localStorage.getItem(ONSET_KEY);
    if (!prev || Date.now() - Date.parse(prev) > ONSET_FRESH_MS) recordOnset();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop]);

  function recordOnset() {
    const now = new Date().toISOString();
    localStorage.setItem(ONSET_KEY, now);
    setOnset(now);
  }
  async function notify() {
    if (!isPatient || !consents.cloud_sync) return;
    const body = { assessments: [{ id: crypto.randomUUID(), kind: "befast" as const, recorded_at: new Date().toISOString(),
      data: { positive: signs, onset_at: onset, source: "emergency_page" } }] };
    try { unwrap(await api.POST("/api/v1/patients/{patient_id}/sync", { params: { path: { patient_id: user.id } }, body })); }
    catch { await enqueue(user.id, body); } // offline: delivered when back online
    setSent(true);
  }
  const toggle = (s: Sign) => setSigns((v) => (v.includes(s) ? v.filter((x) => x !== s) : [...v, s]));

  // What to tell the operator, from the cached profile (works offline).
  const prof = patient?.profile;
  const age = isPatient && prof?.birth_year ? new Date().getFullYear() - prof.birth_year : null;
  const sideWord = prof && prof.affected_side !== "unknown" ? (prof.affected_side === "both" ? t("onb.side.both") : t(`side.${prof.affected_side}` as "side.left")) : t("sos.op.unknown");
  const rows: [string, string][] = [];
  if (isPatient && user) rows.push([t("sos.op.name"), user.display_name]);
  if (age) rows.push([t("sos.op.age"), t("sos.op.ageValue", { age })]);
  if (em?.address) rows.push([t("sos.op.address"), em.address]);
  rows.push([t("sos.op.signs"), signs.length ? signs.map((s) => t(`sos.${s}.short` as "sos.face.short")).join(", ") : t("sos.op.signsNone")]);
  rows.push([t("sos.op.onset"), onset ? `${fmt.time(onset)}, ${fmt.date(onset)}` : t("sos.op.onsetNone")]);
  if (isPatient && prof) rows.push([t("sos.op.history"), prof.stroke_date ? t("sos.op.historyValue", { date: fmt.date(prof.stroke_date), side: sideWord }) : t("sos.op.historyNoDate", { side: sideWord })]);
  if (em?.blood_thinner) rows.push([t("sos.op.thinner"), t(`emg2.thinner.${em.blood_thinner}` as "emg2.thinner.yes")]);
  if (em?.notes) rows.push([t("sos.op.notes"), em.notes]);
  const operatorText = rows.map(([k, v]) => `${k}: ${v}`).join(". ");
  const opList = <dl>{rows.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

  const call119 = (testId: string) => (
    <a className="btn btn-danger btn-block btn-call" href="tel:119" data-testid={testId}><Phone aria-hidden="true" className="btn-icon" /><span>{t("sos.call")}</span></a>
  );

  return (
    <Page title={t("sos.title")} lead={stop ? undefined : t("sos.lead")}>
      {stop && (
        <div className="sos-stop" role="alert" data-testid="sos-stop">
          <p className="banner-title"><AlertTriangle aria-hidden="true" className="inline-icon" /> {t("sos.stopTitle")}</p>
          <p>{t("sos.stopBody")}</p>
          {flags.length > 0 && <p>{t("sos.stopFlags")} {flags.map((f) => t(`flag.${f}` as "flag.fall")).join(", ")}.</p>}
        </div>
      )}
      {/* Calling is the first action on the page, not the last: no scrolling in an emergency. */}
      <div className="sos-actions">
        {call119("sos-call")}
        {isPatient && (em?.family_phone
          ? <a className="btn btn-block btn-call" href={telHref(em.family_phone)} data-testid="sos-call-family"><UserRound aria-hidden="true" className="btn-icon" /><span>{em.family_name ? t("sos.callFamily", { name: em.family_name }) : t("sos.callFamilyGeneric")}</span></a>
          : <LinkButton block icon={UserRound} href={href("settings", {}, { section: "emergency" })}>{t("sos.addFamily")}</LinkButton>)}
      </div>

      {stop && isPatient && (consents.cloud_sync
        ? <Banner tone={online ? "ok" : "info"} live>{t(online ? "sos.notifyAuto" : "sos.notifyQueued")}</Banner>
        : <Banner tone="info">{t("sos.noConsent")}</Banner>)}

      <Banner tone="warning" title={t("sos.whenTitle")}>{t("sos.when")}</Banner>
      <h2 className="card-title" id="sos-signs">{t("sos.checklist")}</h2>
      <p className="field-hint">{t("sos.checklistHint")}</p>
      <ul className="sos-signs" aria-labelledby="sos-signs">
        {SIGNS.map((s) => {
          const Icon = ICON[s];
          const on = signs.includes(s);
          const text = t(`sos.${s}` as "sos.face");
          return (
            <li key={s} className="sos-sign">
              <button type="button" className="choice sos-sign-main" aria-pressed={on} onClick={() => toggle(s)} data-testid={`sos-sign-${s}`}>
                <span className="sos-letter" aria-hidden="true">{t(`sos.${s}.letter` as "sos.face.letter")}<Icon /></span>
                <span className="sos-sign-text">{text}</span>
                <span className="choice-check" aria-hidden="true">{on ? "✓" : ""}</span>
              </button>
              <Button className="sos-listen" icon={Volume2} aria-label={`${t("sos.listen")}: ${t(`sos.${s}.short` as "sos.face.short")}`}
                onClick={() => tts.speak(t("sos.speakSign", { letter: t(`sos.${s}.letter` as "sos.face.letter"), text }), lang)} />
            </li>
          );
        })}
      </ul>
      <Button block icon={Volume2} onClick={() => tts.speak([t("sos.when"), ...SIGNS.map((s) => t(`sos.${s}` as "sos.face")), t("sos.timeBody"), t("sos.spoken")].join(". "), lang)}>
        {t("sos.listenAll")}
      </Button>
      {signs.length > 0 && !stop && <Banner tone="error" title={t("sos.positiveTitle")}>{t("sos.positive")}</Banner>}
      {signs.length > 0 && call119("sos-call-again")}

      <Card title={<><Clock aria-hidden="true" className="inline-icon" /> {t("sos.timeTitle")}</>}>
        <p data-testid="sos-onset">{onset ? t("sos.onsetAt", { time: fmt.time(onset), date: fmt.date(onset) }) : t("sos.timeBody")}</p>
        <div className="actions">
          <Button variant="primary" icon={Clock} onClick={recordOnset}>{t(onset ? "sos.onsetUpdate" : "sos.onsetNow")}</Button>
          <Button icon={Volume2} onClick={() => tts.speak(t("sos.spoken"), lang)}>{t("sos.readAloud")}</Button>
        </div>
      </Card>

      <Card title={<><Stethoscope aria-hidden="true" className="inline-icon" /> {t("sos.operatorTitle")}</>}>
        <div className="sos-op" data-testid="sos-operator">
          <p className="muted">{t("sos.operatorLead")}</p>
          {opList}
          {isPatient && !em && <p><a href={href("settings", {}, { section: "emergency" })}>{t("sos.op.fill")}</a></p>}
          {!isPatient && <p className="muted">{t("sos.op.empty")}</p>}
        </div>
        <div className="actions">
          <Button icon={Volume2} onClick={() => tts.speak(t("sos.spokenOperator", { text: operatorText }), lang)}>{t("sos.readAloud")}</Button>
          <Button onClick={() => setBig(true)} data-testid="sos-show-big">{t("sos.showBig")}</Button>
        </div>
      </Card>

      {isPatient && signs.length > 0 && !stop && (
        consents.cloud_sync ? (
          sent ? <Banner tone="ok" live>{t("sos.notified")}</Banner>
            : <Button block onClick={() => void notify()}>{t("sos.notify")}</Button>
        ) : <Banner tone="info">{t("sos.noConsent")}</Banner>
      )}

      <Card title={t("sos.selfCheck")}>
        <p>{t("sos.selfCheckHint")}</p>
        <LinkButton icon={Smile} href={href("befast")}>{t("sos.selfCheck")}</LinkButton>
      </Card>
      <p className="muted">{t("common.notMedical")}</p>

      {big && (
        <div className="sos-big sos-op" role="dialog" aria-modal="true" aria-label={t("sos.operatorTitle")} data-testid="sos-big">
          <h2>{t("sos.operatorTitle")}</h2>
          {opList}
          <div className="actions">
            {call119("sos-call-big")}
            <Button icon={X} onClick={() => setBig(false)}>{t("sos.closeBig")}</Button>
          </div>
        </div>
      )}
    </Page>
  );
}
