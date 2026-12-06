import { api, ApiError, unwrap } from "@regain/api-client";
import { Download, LogOut, Save, Share2, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth, usePatientUpdater, useT } from "../app/context";
import { href, navigate, useRoute } from "../app/router";
import { CameraCheck, MicCheck } from "../components/DeviceCheck";
import { Banner, Button, Card, ChoiceGroup, LinkButton, Page, TextField, Toggle } from "../components/ui";
import { platform, usePwa } from "../pwa/pwa";
import { DisplaySettings } from "./DisplaySettings";
import { InviteCode } from "./Onboarding";
import { DeleteAccount, downloadMyData } from "./Privacy";
import { AlertPrefsCard } from "./ProgressViews";
import { currentSubscription, pushSupported, subscribe, unsubscribe } from "../pwa/push";

/** Web Push on this device (Block 14). */
function NotificationsCard() {
  const { t, lang } = useT();
  const [on, setOn] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { void currentSubscription().then((s) => setOn(Boolean(s))); }, []);
  if (!pushSupported()) return <Card title={t("push.title")}><p className="muted">{t("push.unsupported")}</p></Card>;
  return (
    <Card title={t("push.title")}>
      <Toggle label={t("push.toggle")} description={t("push.desc")} checked={on ?? false} onChange={(v) => {
        setMsg(null);
        if (v) void subscribe(lang).then((r) => { setOn(r === "ok"); if (r !== "ok") setMsg(r); }).catch(() => setMsg("error"));
        else void unsubscribe().then(() => setOn(false));
      }} />
      {msg === "denied" && <Banner tone="info">{t("push.denied")}</Banner>}
      {msg === "error" && <Banner tone="error">{t("push.error")}</Banner>}
    </Card>
  );
}

type Thinner = "yes" | "no" | "unknown";
const PHONE_RE = /^\+?[0-9 ()-]+$/;
const phoneOk = (v: string) => v === "" || (PHONE_RE.test(v) && v.replace(/\D/g, "").length >= 6 && v.replace(/\D/g, "").length <= 20);

/** Emergency details (Block 15): who to call and what the 119 operator needs. Shown only on the Emergency page. */
function EmergencyInfoCard({ patientId }: { patientId: string }) {
  const { t, tAny } = useT();
  const { patient } = useAuth();
  const refresh = usePatientUpdater();
  const em = patient?.profile.emergency;
  const [name, setName] = useState(em?.family_name ?? "");
  const [phone, setPhone] = useState(em?.family_phone ?? "");
  const [address, setAddress] = useState(em?.address ?? "");
  const [thinner, setThinner] = useState<Thinner | null>(em?.blood_thinner ?? null);
  const [notes, setNotes] = useState(em?.notes ?? "");
  const [state, setState] = useState<"idle" | "busy" | "saved" | string>("idle");
  async function save() {
    if (!phoneOk(phone)) return;
    setState("busy");
    try {
      unwrap(await api.PATCH("/api/v1/patients/{patient_id}/profile", { params: { path: { patient_id: patientId } }, body: {
        emergency: { family_name: name || null, family_phone: phone || null, address: address || null, blood_thinner: thinner, notes: notes || null },
      } }));
      await refresh();
      setState("saved");
    } catch (e) { setState(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  return (
    <Card title={t("emg2.title")}>
      <p>{t("emg2.lead")}</p>
      <TextField label={t("emg2.familyName")} value={name} onChange={setName} maxLength={80} autoComplete="off" />
      <TextField label={t("emg2.familyPhone")} hint={t("emg2.familyPhoneHint")} value={phone} onChange={setPhone} type="tel" inputMode="tel"
        maxLength={24} error={phoneOk(phone) ? undefined : t("emg2.phoneInvalid")} autoComplete="off" />
      <TextField label={t("emg2.address")} value={address} onChange={setAddress} maxLength={200} autoComplete="street-address" />
      <ChoiceGroup<Thinner> legend={t("emg2.thinner")} value={thinner} onChange={setThinner} options={[
        { value: "yes", label: t("emg2.thinner.yes") }, { value: "no", label: t("emg2.thinner.no") }, { value: "unknown", label: t("emg2.thinner.unknown") },
      ]} />
      <TextField label={t("emg2.notes")} hint={t("emg2.notesHint")} value={notes} onChange={setNotes} maxLength={300} />
      <Button variant="primary" icon={Save} busy={state === "busy"} onClick={() => void save()} disabled={!phoneOk(phone)}>{t("emg2.save")}</Button>
      {state === "saved" && <Banner tone="ok" live>{t("emg2.saved")}</Banner>}
      {state !== "idle" && state !== "busy" && state !== "saved" && <Banner tone="error">{tAny(state, "errors.unexpected_response")}</Banner>}
    </Card>
  );
}

export function SettingsScreen() {
  const { t, tAny } = useT();
  const { user, consents, logout, status } = useAuth();
  const pwa = usePwa();
  const [err, setErr] = useState<string | null>(null);
  const [invite, setInvite] = useState<{ code: string; expires_at: string } | null>(null);
  const isPatient = user?.role === "patient";
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response");
  const route = useRoute();
  const emergencyRef = useRef<HTMLDivElement>(null);
  // #/pengaturan?section=emergency (from the Emergency page): scroll to the emergency details.
  useEffect(() => {
    if (route.query.get("section") === "emergency") emergencyRef.current?.scrollIntoView({ block: "start" });
  }, [route.query]);

  return (
    <Page title={t("settings.title")}>
      {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
      <Card title={t("settings.display")}><DisplaySettings /></Card>
      <Card title={t("settings.devices")}><CameraCheck /><MicCheck /></Card>
      {user && <NotificationsCard />}
      {isPatient && (
        <Card title={t("settings.privacy")}>
          <p>{t("pc.summary", { n: (["cloud_sync", "caregiver_alerts", "ai_summary", "research"] as const).filter((k) => consents[k]).length, total: 4 })}</p>
          <LinkButton variant="primary" icon={ShieldCheck} href={href("privacy")}>{t("pc.open")}</LinkButton>
        </Card>
      )}
      {isPatient && user && <div ref={emergencyRef} id="emergency"><EmergencyInfoCard patientId={user.id} /></div>}
      {isPatient && user && <AlertPrefsCard patientId={user.id} canEdit />}
      {isPatient && (
        <Card title={t("settings.family")}>
          <p>{t("settings.familyBody")}</p>
          {invite ? <InviteCode code={invite.code} expires={invite.expires_at} /> : (
            <Button icon={Share2} onClick={() => void api.POST("/api/v1/patients/{patient_id}/invites", {
              params: { path: { patient_id: user!.id } }, body: { relation: "caregiver" } }).then(unwrap).then(setInvite).catch(fail)}>
              {t("onb.family.create")}
            </Button>
          )}
        </Card>
      )}
      {!pwa.installed && (pwa.canInstall || platform() === "ios") && (
        <Card title={t("install.title")}>
          {pwa.canInstall ? <Button icon={Download} onClick={() => void pwa.install()}>{t("install.button")}</Button> : <p>{t("install.ios")}</p>}
        </Card>
      )}
      <Card title={t("settings.account")}>
        {status === "authed" && user ? (
          <>
            <p>{t("settings.signedInAs", { name: user.display_name, login: user.email ?? user.phone ?? "" })}</p>
            <div className="actions">
              {isPatient && <Button icon={Download} onClick={() => void downloadMyData(user.id).catch(fail)}>{t("settings.export")}</Button>}
              <Button icon={LogOut} onClick={() => void logout().then(() => navigate("welcome"))}>{t("settings.logout")}</Button>
              <DeleteAccount onError={setErr} />
            </div>
          </>
        ) : (
          <div className="actions">
            <LinkButton variant="primary" href={href("login")}>{t("welcome.login")}</LinkButton>
            <LinkButton href={href("register")}>{t("welcome.create")}</LinkButton>
          </div>
        )}
        <p className="muted">{t("settings.version", { version: __APP_VERSION__ })}</p>
      </Card>
    </Page>
  );
}
