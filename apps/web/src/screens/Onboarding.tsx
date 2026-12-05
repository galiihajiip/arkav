/** M0 onboarding for a new patient: 7 short steps, each saved to the backend before moving on. */
import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import { ArrowLeft, ArrowRight, Check, Copy, Play, Share2 } from "lucide-react";
import { useState } from "react";
import { useAuth, useT } from "../app/context";
import { navigate } from "../app/router";
import { CameraCheck, MicCheck } from "../components/DeviceCheck";
import { Banner, Button, ChoiceGroup, MultiChoice, Page, TextField, Toggle } from "../components/ui";
import { DisplaySettings } from "./DisplaySettings";

type Side = Schemas["AffectedSide"];
type Impairment = NonNullable<Schemas["ProfilePatch"]["impairments"]>[number];
const STEPS = ["about", "difficulties", "display", "privacy", "family", "device", "done"] as const;

export function OnboardingScreen() {
  const { t, tAny } = useT();
  const { user, patient, consents, setConsent, refresh } = useAuth();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const prof = patient?.profile;
  const [birthYear, setBirthYear] = useState(prof?.birth_year ? String(prof.birth_year) : "");
  const [side, setSide] = useState<Side | null>(prof && prof.affected_side !== "unknown" ? prof.affected_side : null);
  const [impairments, setImpairments] = useState<Impairment[]>((prof?.impairments ?? []) as Impairment[]);
  // Explicit consent (UU PDP No. 27/2022, like GDPR): never pre-ticked; the person switches it on themselves.
  const [cloud, setCloud] = useState(consents.cloud_sync ?? false);
  const [alerts, setAlerts] = useState(consents.caregiver_alerts ?? false);
  const [invite, setInvite] = useState<{ code: string; expires_at: string } | null>(null);
  const [yearErr, setYearErr] = useState<string | null>(null);
  if (!user) return null;
  const pid = user.id;

  async function patchProfile(body: Schemas["ProfilePatch"]) {
    unwrap(await api.PATCH("/api/v1/patients/{patient_id}/profile", { params: { path: { patient_id: pid } }, body }));
  }

  async function next() {
    setErr(null);
    const name = STEPS[step];
    if (name === "about") {
      const y = birthYear ? Number(birthYear) : null;
      if (y !== null && (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear())) { setYearErr(t("onb.birthYearInvalid")); return; }
      setYearErr(null);
    }
    setBusy(true);
    try {
      if (name === "about") await patchProfile({ birth_year: birthYear ? Number(birthYear) : null, affected_side: side ?? "unknown" });
      if (name === "difficulties") await patchProfile({ impairments });
      if (name === "privacy") { await setConsent("cloud_sync", cloud); await setConsent("caregiver_alerts", alerts); }
      if (name === "done") {
        await patchProfile({ extra: { ...(prof?.extra ?? {}), onboarded: true, onboarded_at: new Date().toISOString() } });
        await refresh();
        navigate("exercise");
        return;
      }
      if (name === "about" || name === "difficulties") await refresh();
      setStep(step + 1);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus());
    } catch (e) {
      setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response");
    } finally { setBusy(false); }
  }

  async function makeInvite() {
    setErr(null); setBusy(true);
    try {
      setInvite(unwrap(await api.POST("/api/v1/patients/{patient_id}/invites", { params: { path: { patient_id: pid } }, body: { relation: "caregiver" } })));
    } catch (e) { setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); } finally { setBusy(false); }
  }

  const name = STEPS[step]!;
  const stepLabel = t("onb.step", { n: step + 1, total: STEPS.length });
  const primary = (
    <Button variant="primary" block busy={busy} icon={name === "done" ? Play : ArrowRight} onClick={() => void next()}>
      {t(name === "done" ? "onb.firstExercise" : name === "family" && !invite ? "onb.skip" : "common.next")}
    </Button>
  );
  const secondary = step > 0 && name !== "done"
    ? <Button block icon={ArrowLeft} onClick={() => setStep(step - 1)}>{t("common.back")}</Button> : undefined;
  const error = err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>;

  switch (name) {
    case "about":
      return (
        <Page step={stepLabel} title={t("onb.about.title", { name: user.display_name })} lead={t("onb.about.lead")} primary={primary}>
          {error}
          <ChoiceGroup legend={t("onb.side")} hint={t("onb.sideHint")} value={side} onChange={setSide} options={[
            { value: "right", label: t("onb.side.right") }, { value: "left", label: t("onb.side.left") },
            { value: "both", label: t("onb.side.both") }, { value: "unknown", label: t("onb.side.unknown") },
          ]} />
          <TextField label={t("onb.birthYear")} hint={t("onb.optional")} inputMode="numeric" pattern="[0-9]*" maxLength={4}
            value={birthYear} onChange={(v) => setBirthYear(v.replace(/\D/g, ""))} error={yearErr ?? undefined} />
        </Page>
      );
    case "difficulties":
      return (
        <Page step={stepLabel} title={t("onb.diff.title")} lead={t("onb.diff.lead")} primary={primary} secondary={secondary}>
          {error}
          <MultiChoice<Impairment> legend={t("onb.diff.legend")} value={impairments} onChange={setImpairments} options={[
            { value: "hand", label: t("impairment.hand") }, { value: "upper_limb", label: t("impairment.upper_limb") },
            { value: "face", label: t("impairment.face") }, { value: "speech", label: t("impairment.speech") },
            { value: "cognition", label: t("impairment.cognition") }, { value: "balance", label: t("impairment.balance") },
            { value: "vision", label: t("impairment.vision") }, { value: "swallowing", label: t("impairment.swallowing") },
          ]} />
        </Page>
      );
    case "display":
      return (
        <Page step={stepLabel} title={t("onb.display.title")} lead={t("onb.display.lead")} primary={primary} secondary={secondary}>
          <DisplaySettings />
        </Page>
      );
    case "privacy":
      return (
        <Page step={stepLabel} title={t("onb.privacy.title")} lead={t("onb.privacy.lead")} primary={primary} secondary={secondary}>
          {error}
          <Toggle label={t("consent.cloud_sync")} description={t("consent.cloud_sync.desc")} checked={cloud} onChange={setCloud} />
          <Toggle label={t("consent.caregiver_alerts")} description={t("consent.caregiver_alerts.desc")} checked={alerts} onChange={setAlerts} />
          <Banner tone="info">{t("onb.privacy.change")}</Banner>
        </Page>
      );
    case "family":
      return (
        <Page step={stepLabel} title={t("onb.family.title")} lead={t("onb.family.lead")} primary={primary} secondary={secondary}>
          {error}
          {invite ? <InviteCode code={invite.code} expires={invite.expires_at} /> : (
            <Button variant="secondary" block busy={busy} icon={Share2} onClick={() => void makeInvite()}>{t("onb.family.create")}</Button>
          )}
        </Page>
      );
    case "device":
      return (
        <Page step={stepLabel} title={t("onb.device.title")} lead={t("onb.device.lead")} primary={primary} secondary={secondary}>
          <CameraCheck />
          <MicCheck />
        </Page>
      );
    default:
      return (
        <Page step={stepLabel} title={t("onb.done.title")} lead={t("onb.done.lead")} primary={primary}
          secondary={<Button block icon={Check} onClick={() => void (async () => {
            setBusy(true);
            try { await patchProfile({ extra: { ...(prof?.extra ?? {}), onboarded: true } }); await refresh(); navigate("home"); }
            catch (e) { setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); } finally { setBusy(false); }
          })()}>{t("onb.toHome")}</Button>}>
          {error}
        </Page>
      );
  }
}

/** Big, readable invite code with copy and share (WhatsApp is how most families coordinate). */
export function InviteCode({ code, expires }: { code: string; expires: string }) {
  const { t, fmt } = useT();
  const [copied, setCopied] = useState(false);
  const text = t("invite.shareText", { code });
  return (
    <div className="invite">
      <p className="field-label">{t("invite.yourCode")}</p>
      <p className="invite-code" aria-label={code.split("").join(" ")}>{code}</p>
      <p className="muted">{t("invite.expires", { date: fmt.date(expires) })}</p>
      <div className="actions">
        <Button icon={copied ? Check : Copy} onClick={() => { void navigator.clipboard?.writeText(code).then(() => setCopied(true)); }}>
          {t(copied ? "invite.copied" : "invite.copy")}
        </Button>
        <Button icon={Share2} onClick={() => {
          if (navigator.share) void navigator.share({ text }).catch(() => undefined);
          else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
        }}>{t("invite.share")}</Button>
      </div>
    </div>
  );
}
