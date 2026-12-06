/**
 * The frame every screen lives in: top bar (one-tap language switch, Help, Emergency), navigation (bottom on phones,
 * side on tablets/desktop, on the user's strong-hand side), and app-level status banners (offline, uploads waiting,
 * update available). Camera exercises cover all of it with their own fullscreen stage.
 */
import { BarChart3, HelpCircle, Home, Languages, Phone, Settings, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { STORAGE_FULL_EVENT } from "../offline/storage";
import { useDemoEnabled } from "./demo";
import { useOutbox } from "../offline/useOutbox";
import { useOnline, usePwa } from "../pwa/pwa";
import { Banner, Button } from "../components/ui";
import { useAuth, usePrefs, useT } from "./context";
import { href, type Route, type RouteName } from "./router";

interface NavItem { route: RouteName; label: string; icon: typeof Home }

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { t, tAny, lang } = useT();
  const { update } = usePrefs();
  const { user, status, consents } = useAuth();
  const online = useOnline();
  const pwa = usePwa();
  const outbox = useOutbox(user?.role === "patient");
  const inExercise = route.name === "exercise";
  const [storageFull, setStorageFull] = useState(false);
  const demo = useDemoEnabled();
  useEffect(() => {
    const on = () => setStorageFull(true);
    window.addEventListener(STORAGE_FULL_EVENT, on);
    return () => window.removeEventListener(STORAGE_FULL_EVENT, on);
  }, []);

  const member = user?.role === "caregiver" || user?.role === "therapist";
  const nav: NavItem[] = status === "authed"
    ? [
      { route: "home", label: t(member ? "nav.patients" : "nav.home"), icon: member ? Users : Home },
      ...(member ? [] : [{ route: "progress" as const, label: t("nav.progress"), icon: BarChart3 }]),
      { route: "help", label: t("nav.help"), icon: HelpCircle },
      { route: "settings", label: t("nav.settings"), icon: Settings },
    ]
    : [
      { route: "welcome", label: t("nav.home"), icon: Home },
      { route: "help", label: t("nav.help"), icon: HelpCircle },
      { route: "settings", label: t("nav.settings"), icon: Settings },
    ];
  const active = (r: RouteName) => route.name === r || (r === "home" && route.name === "patient") ||
    (r === "welcome" && (route.name === "home" || route.name === "login" || route.name === "register"));

  return (
    <div className="shell">
      <a className="skip-link" href="#main">{t("common.skip")}</a>
      <header className="topbar">
        <a className="brand" href={href(status === "authed" ? "home" : "welcome")} aria-label={t("brand.home")}>
          <img src="/icons/icon.svg" alt="" width={36} height={36} /> <span>REGAIN</span>
        </a>
        <div className="topbar-actions">
          <button type="button" className="topbar-btn" lang={lang === "id" ? "en" : "id"}
            onClick={() => update({ lang: lang === "id" ? "en" : "id" })}>
            <Languages aria-hidden="true" /><span>{lang === "id" ? "English" : "Bahasa Indonesia"}</span>
          </button>
          <a className="topbar-btn topbar-help" href={href("help")}><HelpCircle aria-hidden="true" /><span>{t("nav.help")}</span></a>
          <a className="topbar-btn topbar-emergency" href={href("emergency")}>
            <Phone aria-hidden="true" /><span>{t("nav.emergency")}</span>
          </a>
        </div>
      </header>

      <nav className="nav" aria-label={t("nav.label")}>
        <ul>
          {nav.map((n) => (
            <li key={n.route}>
              <a href={href(n.route)} aria-current={active(n.route) ? "page" : undefined} className="nav-item">
                <n.icon aria-hidden="true" /><span>{n.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <main id="main" className="main">
        <div className="banners" aria-live="polite">
          {/* Demo mode: a strip above the content, never in the top bar (Emergency must always fit there). */}
          {demo && <a className="demo-strip" href={href("demo")} data-testid="demo-badge">{t("demo.badge")}</a>}
          {!online && <Banner tone="warning" title={t("offline.title")}>{t("offline.body")}</Banner>}
          {storageFull && <Banner tone="error" title={t("storage.fullTitle")}
            action={<Button onClick={() => setStorageFull(false)}>{t("storage.dismiss")}</Button>}>{t("storage.full")}</Banner>}
          {!inExercise && pwa.needRefresh && (
            <Banner tone="info" title={t("pwa.updateTitle")} action={
              <div className="actions-inline">
                <Button variant="primary" onClick={pwa.update}>{t("pwa.updateNow")}</Button>
                <Button onClick={pwa.dismissUpdate}>{t("pwa.later")}</Button>
              </div>}>{t("pwa.updateBody")}</Banner>
          )}
          {!inExercise && outbox.count > 0 && (
            <Banner tone={outbox.lastError && online ? "warning" : "info"} title={t("outbox.title", { count: outbox.count })}
              action={online ? <Button onClick={() => void outbox.send()}>{t("outbox.sendNow")}</Button> : undefined}>
              {outbox.lastError === "consent_required" || consents.cloud_sync === false ? t("outbox.noConsent")
                : outbox.lastError && online ? tAny(`errors.${outbox.lastError}`, "errors.unexpected_response") : t("outbox.body")}
            </Banner>
          )}
        </div>
        {children}
      </main>
    </div>
  );
}
