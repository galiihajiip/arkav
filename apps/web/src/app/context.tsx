/**
 * App-wide state: preferences (applied to <html>), language/i18n, and the signed-in account.
 * Screens read these through hooks; presentational components receive plain props.
 */
import { api, ApiError, unwrap, type Schemas } from "@regain/api-client";
import {
  detectLang, formatters, translate, translateAny, type Key, type Lang, type Vars,
} from "@regain/i18n";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { autoTextScale, effectiveHand, fromServer, loadPrefs, savePrefs, toServer, type Prefs } from "../prefs/prefs";

// ---- Preferences + i18n -----------------------------------------------------------------------------------------

interface PrefsCtx {
  prefs: Prefs;
  update: (patch: Partial<Prefs>) => void;
  replace: (p: Prefs) => void;
  lang: Lang;
  hand: "left" | "right";
  setAffectedSide: (side: string | null) => void;
}
const PrefsContext = createContext<PrefsCtx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [affected, setAffectedSide] = useState<string | null>(null);
  const [autoScale, setAutoScale] = useState(() => autoTextScale());
  const lang: Lang = prefs.lang === "auto" ? detectLang(navigator.languages ?? [navigator.language]) : prefs.lang;
  const hand = effectiveHand(prefs.controlsSide, affected);

  useEffect(() => savePrefs(prefs), [prefs]);
  useEffect(() => {
    const on = () => setAutoScale(autoTextScale());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dataset.theme = prefs.theme;
    root.dataset.hand = hand;
    root.style.setProperty("--text-scale", String(prefs.textAuto ? autoScale : prefs.textScale));
  }, [lang, prefs.theme, prefs.textAuto, prefs.textScale, autoScale, hand]);

  const update = useCallback((patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch })), []);
  const value = useMemo(() => ({ prefs, update, replace: setPrefs, lang, hand, setAffectedSide }), [prefs, update, lang, hand]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsCtx {
  const c = useContext(PrefsContext);
  if (!c) throw new Error("usePrefs outside PrefsProvider");
  return c;
}

export type T = (key: Key, vars?: Vars) => string;
export function useT() {
  const { lang } = usePrefs();
  return useMemo(() => ({
    lang,
    t: ((key: Key, vars?: Vars) => translate(lang, key, vars)) as T,
    tAny: (key: string | null | undefined, fallback: Key, vars?: Vars) => translateAny(lang, key, fallback, vars),
    fmt: formatters(lang),
  }), [lang]);
}

// ---- Account ----------------------------------------------------------------------------------------------------

export type User = Schemas["UserOut"];
export type Patient = Schemas["PatientOut"];
export type ConsentKind = Schemas["ConsentKind"];
type Status = "loading" | "anon" | "authed";

interface AuthCtx {
  status: Status;
  user: User | null;
  patient: Patient | null;
  consents: Partial<Record<ConsentKind, boolean>>;
  offline: boolean; // signed in from the cached account while the server was unreachable
  refresh: () => Promise<void>;
  login: (login: string, password: string) => Promise<void>;
  register: (body: Omit<Schemas["RegisterIn"], "preferences" | "transport">) => Promise<void>;
  logout: () => Promise<void>;
  setConsent: (kind: ConsentKind, granted: boolean) => Promise<void>;
}
const AuthContext = createContext<AuthCtx | null>(null);
const CACHE = "regain.account";

function cache(user: User | null, patient: Patient | null, consents: AuthCtx["consents"]) {
  try {
    if (user) localStorage.setItem(CACHE, JSON.stringify({ user, patient, consents }));
    else localStorage.removeItem(CACHE);
  } catch { /* ignore */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { prefs, replace, setAffectedSide } = usePrefs();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [consents, setConsents] = useState<AuthCtx["consents"]>({});
  const [offline, setOffline] = useState(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const syncReady = useRef(false);

  const loadAccount = useCallback(async (u: User, applyServerPrefs: boolean) => {
    let p: Patient | null = null;
    let c: AuthCtx["consents"] = {};
    if (u.role === "patient") {
      p = unwrap(await api.GET("/api/v1/patients/{patient_id}", { params: { path: { patient_id: u.id } } }));
      const list = unwrap(await api.GET("/api/v1/patients/{patient_id}/consents", { params: { path: { patient_id: u.id } } }));
      c = Object.fromEntries(list.map((x) => [x.kind, x.granted]));
    }
    if (applyServerPrefs) replace(fromServer(u.preferences, prefsRef.current));
    setUser(u); setPatient(p); setConsents(c); setOffline(false);
    setAffectedSide(p?.profile.affected_side ?? null);
    cache(u, p, c);
    setStatus("authed");
    syncReady.current = true;
  }, [replace, setAffectedSide]);

  const signOutLocal = useCallback(() => {
    setUser(null); setPatient(null); setConsents({}); cache(null, null, {}); setAffectedSide(null); setStatus("anon");
  }, [setAffectedSide]);

  const refresh = useCallback(async () => {
    try {
      const u = unwrap(await api.GET("/api/v1/auth/session")).user ?? null;
      if (!u) { signOutLocal(); return; }
      await loadAccount(u, !syncReady.current);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { signOutLocal(); return; }
      // Offline or server down: keep working with the cached account (exercises are on-device anyway).
      try {
        const c = JSON.parse(localStorage.getItem(CACHE) ?? "null") as { user: User; patient: Patient | null; consents: AuthCtx["consents"] } | null;
        if (c?.user) {
          setUser(c.user); setPatient(c.patient); setConsents(c.consents); setOffline(true);
          setAffectedSide(c.patient?.profile.affected_side ?? null); setStatus("authed"); return;
        }
      } catch { /* ignore */ }
      setStatus("anon");
    }
  }, [loadAccount, setAffectedSide, signOutLocal]);

  useEffect(() => { void refresh(); }, [refresh]);

  // Push preference changes to the profile (debounced). Failures are retried with the next change.
  useEffect(() => {
    if (status !== "authed" || offline || !syncReady.current) return;
    const h = setTimeout(() => {
      api.PATCH("/api/v1/auth/me", { body: { preferences: toServer(prefs) } })
        .then(unwrap).catch((e) => console.warn("preferences not synced yet", e));
    }, 800);
    return () => clearTimeout(h);
  }, [prefs, status, offline]);

  const login = useCallback(async (loginId: string, password: string) => {
    const out = unwrap(await api.POST("/api/v1/auth/login", { body: { login: loginId, password } }));
    syncReady.current = false;
    await loadAccount(out.user, true);
  }, [loadAccount]);

  const register = useCallback(async (body: Omit<Schemas["RegisterIn"], "preferences" | "transport">) => {
    const out = unwrap(await api.POST("/api/v1/auth/register", { body: { ...body, preferences: toServer(prefsRef.current) } }));
    syncReady.current = false;
    await loadAccount(out.user, false);
  }, [loadAccount]);

  const logout = useCallback(async () => {
    try { await api.POST("/api/v1/auth/logout").then((r) => { if (!r.response.ok && r.response.status !== 401) unwrap(r); }); }
    finally {
      setUser(null); setPatient(null); setConsents({}); cache(null, null, {}); setAffectedSide(null);
      syncReady.current = false; setStatus("anon");
    }
  }, [setAffectedSide]);

  const setConsent = useCallback(async (kind: ConsentKind, granted: boolean) => {
    if (!user) return;
    const list = unwrap(await api.POST("/api/v1/patients/{patient_id}/consents", {
      params: { path: { patient_id: user.id } }, body: { kind, granted },
    }));
    const c = Object.fromEntries(list.map((x) => [x.kind, x.granted]));
    setConsents(c);
    cache(user, patient, c);
  }, [user, patient]);

  const value = useMemo<AuthCtx>(() => ({
    status, user, patient, consents, offline, refresh, login, register, logout, setConsent,
  }), [status, user, patient, consents, offline, refresh, login, register, logout, setConsent]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}

/** Update the cached patient after a profile change (onboarding, settings). */
export function usePatientUpdater() {
  const { refresh } = useAuth();
  return refresh;
}
