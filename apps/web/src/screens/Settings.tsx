import { api, ApiError, unwrap } from "@regain/api-client";
import { Download, LogOut, Share2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth, useT } from "../app/context";
import { href, navigate } from "../app/router";
import { CameraCheck, MicCheck } from "../components/DeviceCheck";
import { Banner, Button, Card, ConfirmDialog, LinkButton, Page, TextField, Toggle } from "../components/ui";
import { clear, STORES } from "../offline/db";
import { platform, usePwa } from "../pwa/pwa";
import { DisplaySettings } from "./DisplaySettings";
import { InviteCode } from "./Onboarding";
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

export function SettingsScreen() {
  const { t, tAny } = useT();
  const { user, consents, setConsent, logout, status } = useAuth();
  const pwa = usePwa();
  const [err, setErr] = useState<string | null>(null);
  const [invite, setInvite] = useState<{ code: string; expires_at: string } | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");
  const isPatient = user?.role === "patient";
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response");

  async function exportData() {
    try {
      const data = unwrap(await api.GET("/api/v1/patients/{patient_id}/export", { params: { path: { patient_id: user!.id } } }));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `regain-data-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { fail(e); }
  }
  async function deleteAccount() {
    try {
      unwrap(await api.DELETE("/api/v1/auth/me", { body: { password: delPw, confirm: "DELETE" } }));
      await clear(STORES.outbox); await clear(STORES.history);
      setDelOpen(false);
      await logout();
      navigate("welcome");
    } catch (e) { setDelOpen(false); fail(e); }
  }

  return (
    <Page title={t("settings.title")}>
      {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
      <Card title={t("settings.display")}><DisplaySettings /></Card>
      <Card title={t("settings.devices")}><CameraCheck /><MicCheck /></Card>
      {user && <NotificationsCard />}
      {isPatient && (
        <Card title={t("settings.privacy")}>
          <Toggle label={t("consent.cloud_sync")} description={t("consent.cloud_sync.desc")} checked={consents.cloud_sync ?? false}
            onChange={(v) => void setConsent("cloud_sync", v).catch(fail)} />
          <Toggle label={t("consent.caregiver_alerts")} description={t("consent.caregiver_alerts.desc")} checked={consents.caregiver_alerts ?? false}
            onChange={(v) => void setConsent("caregiver_alerts", v).catch(fail)} />
          <Toggle label={t("consent.ai_summary")} description={t("consent.ai_summary.desc")} checked={consents.ai_summary ?? false}
            onChange={(v) => void setConsent("ai_summary", v).catch(fail)} />
          <Toggle label={t("consent.research")} description={t("consent.research.desc")} checked={consents.research ?? false}
            onChange={(v) => void setConsent("research", v).catch(fail)} />
        </Card>
      )}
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
              {isPatient && <Button icon={Download} onClick={() => void exportData()}>{t("settings.export")}</Button>}
              <Button icon={LogOut} onClick={() => void logout().then(() => navigate("welcome"))}>{t("settings.logout")}</Button>
              <Button variant="danger" icon={Trash2} onClick={() => setDelOpen(true)}>{t("settings.delete")}</Button>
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
      <ConfirmDialog open={delOpen} danger title={t("settings.deleteTitle")} confirmLabel={t("settings.deleteConfirm")}
        cancelLabel={t("common.cancel")} onCancel={() => setDelOpen(false)} onConfirm={() => void deleteAccount()}>
        <p>{t(isPatient ? "settings.deleteBodyPatient" : "settings.deleteBody")}</p>
        <TextField label={t("auth.password")} type="password" value={delPw} onChange={setDelPw} autoComplete="current-password" />
      </ConfirmDialog>
    </Page>
  );
}
