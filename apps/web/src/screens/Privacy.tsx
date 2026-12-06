/**
 * Consent centre (M9, Block 15; UU No. 27/2022 PDP): every consent with a plain explanation (what is sent, who sees
 * it, how long), withdraw with a clear consequence, who can see the data (links, remove access), the access log, the
 * consent history, and the rights (download, delete). Nothing is pre-ticked: a consent never given reads "never given".
 * Media (video, sound) is never uploaded, so it has no switch; the page says so instead of offering a fake choice.
 */
import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import { Download, Share2, ShieldCheck, Trash2, UserMinus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAuth, useT, type ConsentKind } from "../app/context";
import { navigate } from "../app/router";
import { Banner, Button, Card, ConfirmDialog, Loading, Page, TextField, Toggle } from "../components/ui";
import { clear, STORES } from "../offline/db";
import { useOnline } from "../pwa/pwa";
import { InviteCode } from "./Onboarding";

type ConsentState = Schemas["ConsentState"];
type Link = Schemas["LinkOut"];
type Audit = Schemas["AuditOut"];
type ConsentEvent = Schemas["ConsentEvent"];
const KINDS: ConsentKind[] = ["cloud_sync", "caregiver_alerts", "ai_summary", "research"];

export async function downloadMyData(patientId: string) {
  const data = unwrap(await api.GET("/api/v1/patients/{patient_id}/export", { params: { path: { patient_id: patientId } } }));
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `regain-data-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Account deletion with password confirmation (shared by Settings and the consent centre). */
export function DeleteAccount({ onError }: { onError: (key: string) => void }) {
  const { t } = useT();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  async function del() {
    try {
      unwrap(await api.DELETE("/api/v1/auth/me", { body: { password: pw, confirm: "DELETE" } }));
      await clear(STORES.outbox); await clear(STORES.history);
      setOpen(false);
      await logout();
      navigate("welcome");
    } catch (e) { setOpen(false); onError(e instanceof ApiError ? e.messageKey : "errors.unexpected_response"); }
  }
  return (
    <>
      <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)}>{t(user?.role === "patient" ? "pc.delete" : "settings.delete")}</Button>
      <ConfirmDialog open={open} danger title={t("settings.deleteTitle")} confirmLabel={t("settings.deleteConfirm")}
        cancelLabel={t("common.cancel")} onCancel={() => setOpen(false)} onConfirm={() => void del()}>
        <p>{t(user?.role === "patient" ? "settings.deleteBodyPatient" : "settings.deleteBody")}</p>
        <TextField label={t("auth.password")} type="password" value={pw} onChange={setPw} autoComplete="current-password" />
      </ConfirmDialog>
    </>
  );
}

export function PrivacyScreen() {
  const { t, tAny, fmt } = useT();
  const { user, setConsent } = useAuth();
  const online = useOnline();
  const [states, setStates] = useState<ConsentState[] | null>(null);
  const [links, setLinks] = useState<Link[]>([]);
  const [log, setLog] = useState<Audit[]>([]);
  const [logN, setLogN] = useState(10);
  const [history, setHistory] = useState<ConsentEvent[]>([]);
  const [open, setOpen] = useState<ConsentKind | null>(null);
  const [withdraw, setWithdraw] = useState<ConsentKind | null>(null);
  const [revoke, setRevoke] = useState<Link | null>(null);
  const [invite, setInvite] = useState<{ code: string; expires_at: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const id = user?.role === "patient" ? user.id : null;
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.messageKey : "errors.unexpected_response");

  const load = useCallback(async () => {
    if (!id) return;
    const p = { params: { path: { patient_id: id } } };
    try {
      const [c, l, a, h] = await Promise.all([
        api.GET("/api/v1/patients/{patient_id}/consents", p).then(unwrap),
        api.GET("/api/v1/patients/{patient_id}/links", p).then(unwrap),
        api.GET("/api/v1/patients/{patient_id}/access-log", { params: { path: { patient_id: id }, query: { limit: 200 } } }).then(unwrap),
        api.GET("/api/v1/patients/{patient_id}/consents/history", p).then(unwrap),
      ]);
      setStates(c); setLinks(l); setLog(a); setHistory(h);
    } catch (e) { fail(e); setStates((s) => s ?? []); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  if (!id) return <Page title={t("pc.title")}><Banner tone="info">{t("errors.forbidden")}</Banner></Page>;
  if (!states) return <Page title={t("pc.title")}><Loading label={t("common.loading")} /></Page>;

  async function change(kind: ConsentKind, granted: boolean) {
    setErr(null);
    try { await setConsent(kind, granted); await load(); } catch (e) { fail(e); }
  }
  const byKind = Object.fromEntries(states.map((s) => [s.kind, s])) as Record<ConsentKind, ConsentState | undefined>;
  const active = links.filter((l) => l.status === "active" || l.status === "pending");
  const kindLabel = (k: string) => t(`consent.${k}` as "consent.research");

  return (
    <Page title={t("pc.title")} lead={t("pc.lead")}>
      {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
      {!online && <Banner tone="info">{t("pc.offline")}</Banner>}
      {msg && <Banner tone="ok" live>{msg}</Banner>}

      <Card title={t("pc.consentsTitle")}>
        {KINDS.map((k) => {
          const s = byKind[k];
          const on = s?.granted ?? false;
          return (
            <div key={k} className="pc-consent" data-testid={`pc-${k}`}>
              <Toggle label={t(`consent.${k}` as "consent.research")} description={t(`consent.${k}.desc` as "consent.research.desc")} checked={on}
                onChange={(v) => { if (!online) return; if (v) void change(k, true); else setWithdraw(k); }} />
              <p className="muted">{s?.updated_at ? t(on ? "pc.since" : "pc.withdrawnOn", { date: fmt.date(s.updated_at) }) : t("pc.never")}</p>
              <Button aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>{t(open === k ? "pc.less" : "pc.more")}</Button>
              {open === k && (
                <dl className="sos-op">
                  <dt>{t("pc.what")}</dt><dd>{t(`pc.${k}.what` as "pc.research.what")}</dd>
                  <dt>{t("pc.who")}</dt><dd>{t(`pc.${k}.who` as "pc.research.who")}</dd>
                  <dt>{t("pc.howLong")}</dt><dd>{t(`pc.${k}.howLong` as "pc.research.howLong")}</dd>
                </dl>
              )}
            </div>
          );
        })}
      </Card>

      <Card title={<><ShieldCheck aria-hidden="true" className="inline-icon" /> {t("pc.mediaTitle")}</>}>
        <p>{t("pc.media")}</p>
      </Card>

      <Card title={t("pc.sharingTitle")}>
        <p>{t("pc.sharingLead")}</p>
        {active.length === 0 ? <p className="muted">{t("pc.sharingNone")}</p> : (
          <ul className="pc-list" data-testid="pc-links">
            {active.map((l) => (
              <li key={l.id}>
                <strong>{l.member_name ?? t(`pc.relation.${l.relation}` as "pc.relation.caregiver")}</strong>
                <span>{t(`pc.relation.${l.relation}` as "pc.relation.caregiver")} · {l.status === "pending"
                  ? t("pc.pending", { date: l.code_expires_at ? fmt.date(l.code_expires_at) : "" })
                  : t("pc.linkedSince", { date: fmt.date(l.accepted_at ?? l.created_at) })}</span>
                <div><Button icon={UserMinus} onClick={() => setRevoke(l)}>{t(l.status === "pending" ? "pc.cancelInvite" : "pc.revoke")}</Button></div>
              </li>
            ))}
          </ul>
        )}
        {invite && <InviteCode code={invite.code} expires={invite.expires_at} />}
        <div className="actions">
          {(["caregiver", "therapist"] as const).map((rel) => (
            <Button key={rel} icon={Share2} onClick={() => void api.POST("/api/v1/patients/{patient_id}/invites", {
              params: { path: { patient_id: id } }, body: { relation: rel } }).then(unwrap).then((r) => { setInvite(r); void load(); }).catch(fail)}>
              {t(rel === "caregiver" ? "pc.inviteFamily" : "pc.inviteTherapist")}
            </Button>
          ))}
        </div>
      </Card>

      <Card title={t("pc.logTitle")}>
        <p className="muted">{t("pc.logLead")}</p>
        {log.length === 0 ? <p>{t("pc.logNone")}</p> : (
          <ul className="pc-list" data-testid="pc-log">
            {log.slice(0, logN).map((e, i) => (
              <li key={i}>
                <span><strong>{e.actor_id === id ? t("audit.you") : e.actor_name ?? t("audit.generic")}</strong>
                  {(e.actor_role === "caregiver" || e.actor_role === "therapist") && e.actor_id !== id ? ` (${t(`pc.relation.${e.actor_role}`)})` : ""} {tAny(`audit.${e.action}`, "audit.generic")}</span>
                <span className="muted">{fmt.date(e.at)} {fmt.time(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
        {log.length > logN && <Button onClick={() => setLogN(logN + 20)}>{t("pc.logMore")}</Button>}
      </Card>

      <Card title={t("pc.historyTitle")}>
        {history.length === 0 ? <p>{t("pc.logNone")}</p> : (
          <ul className="pc-list" data-testid="pc-history">
            {history.slice(0, 20).map((h, i) => (
              <li key={i}><span>{t(h.granted ? "pc.historyGranted" : "pc.historyWithdrawn", { kind: kindLabel(h.kind) })}</span>
                <span className="muted">{fmt.date(h.at)} {fmt.time(h.at)}</span></li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("pc.rightsTitle")}>
        <p>{t("pc.rights")}</p>
        <div className="actions">
          <Button icon={Download} onClick={() => void downloadMyData(id).catch(fail)}>{t("pc.export")}</Button>
          <DeleteAccount onError={setErr} />
        </div>
      </Card>

      <ConfirmDialog open={withdraw !== null} danger title={t("pc.withdrawTitle")} confirmLabel={t("pc.withdrawConfirm")} cancelLabel={t("common.cancel")}
        onCancel={() => setWithdraw(null)} onConfirm={() => { const k = withdraw!; setWithdraw(null); void change(k, false); }}>
        <p><strong>{withdraw ? kindLabel(withdraw) : ""}</strong></p>
        <p>{withdraw ? t(`pc.withdraw.${withdraw}` as "pc.withdraw.research") : ""}</p>
      </ConfirmDialog>
      <ConfirmDialog open={revoke !== null} danger title={t("pc.revokeTitle", { name: revoke?.member_name ?? t(`pc.relation.${revoke?.relation ?? "caregiver"}` as "pc.relation.caregiver") })}
        confirmLabel={t("pc.revokeConfirm")} cancelLabel={t("common.cancel")} onCancel={() => setRevoke(null)}
        onConfirm={() => {
          const l = revoke!; setRevoke(null);
          void api.DELETE("/api/v1/links/{link_id}", { params: { path: { link_id: l.id } } }).then(unwrap)
            .then(() => { setMsg(t("pc.revoked")); return load(); }).catch(fail);
        }}>
        <p>{t("pc.revokeBody", { name: revoke?.member_name ?? t(`pc.relation.${revoke?.relation ?? "caregiver"}` as "pc.relation.caregiver") })}</p>
      </ConfirmDialog>
    </Page>
  );
}
