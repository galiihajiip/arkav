import { useEffect, useState } from "react";
import { ExerciseScreen } from "./screens/Exercise";
import { ApiError, hello } from "./api";
import { detectLang, t, tAny, type Lang } from "./i18n";

type Theme = "system" | "light" | "dark" | "contrast";
const SCALES = [0.9, 1, 1.2, 1.4, 1.6] as const; // 18px … 32px body text

export function App() {
  const [lang, setLang] = useState<Lang>(() => detectLang());
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("regain.theme") as Theme) || "system");
  const [scale, setScale] = useState<number>(() => Number(localStorage.getItem("regain.scale")) || 1);
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" | "error"; count?: number; errorKey?: string }>({ kind: "idle" });

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("regain.lang", lang);
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("regain.theme", theme);
  }, [theme]);
  useEffect(() => {
    document.documentElement.style.setProperty("--text-scale", String(scale));
    localStorage.setItem("regain.scale", String(scale));
  }, [scale]);

  const [route, setRoute] = useState(() => location.hash.split("?")[0]);
  useEffect(() => {
    const on = () => setRoute(location.hash.split("?")[0]);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  async function check() {
    setState({ kind: "busy" });
    try {
      const r = await hello(AbortSignal.timeout(8000));
      setState({ kind: "ok", count: r.total_pings });
    } catch (e) {
      // Show why (offline, timeout, server) in plain language; fall back to the generic message.
      setState({ kind: "error", errorKey: e instanceof ApiError ? e.messageKey : "hello.failed" });
    }
  }

  if (route === "#/latihan") return <ExerciseScreen lang={lang} onExit={() => (location.hash = "")} />;

  return (
    <main>
      <h1>REGAIN</h1>
      <p className="muted">{t(lang, "app.tagline")}</p>

      <a className="primary-link" href="#/latihan">{t(lang, "home.startExercise")}</a>

      <section className="card" aria-labelledby="settings-title">
        <h2 id="settings-title" className="sr-only">Settings</h2>
        <fieldset>
          <legend>{t(lang, "settings.language")}</legend>
          <div className="row">
            {(["id", "en"] as const).map((l) => (
              <button key={l} className="choice" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l === "id" ? "Bahasa Indonesia" : "English"}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "settings.textSize")}</legend>
          <div className="row">
            {SCALES.map((s) => (
              <button key={s} className="choice" aria-pressed={scale === s} onClick={() => setScale(s)}
                style={{ fontSize: `${1.25 * s}rem` }} aria-label={`${Math.round(20 * s)} px`}>
                A
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "settings.theme")}</legend>
          <div className="row">
            {(["system", "light", "dark", "contrast"] as const).map((th) => (
              <button key={th} className="choice" aria-pressed={theme === th} onClick={() => setTheme(th)}>
                {t(lang, `theme.${th}`)}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="card" aria-labelledby="hello-title">
        <h2 id="hello-title">{t(lang, "hello.title")}</h2>
        <p>{t(lang, "hello.body")}</p>
        <button className="primary" onClick={check} disabled={state.kind === "busy"}>
          {state.kind === "busy" ? t(lang, "hello.checking") : t(lang, "hello.button")}
        </button>
        <p role="status" aria-live="polite" style={{ marginTop: "1rem" }}
          className={state.kind === "ok" ? "status-ok" : state.kind === "error" ? "status-error" : ""}>
          {state.kind === "ok" && t(lang, "hello.connected", { count: state.count ?? 0 })}
          {state.kind === "error" && tAny(lang, state.errorKey, "hello.failed")}
        </p>
      </section>
    </main>
  );
}
