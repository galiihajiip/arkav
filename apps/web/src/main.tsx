import "@regain/ui-tokens/fonts.css";
import "@regain/ui-tokens/tokens.css";
import "./app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { detectLang } from "@regain/i18n";
import { App } from "./App";
import { installGlobalErrorHandlers } from "./app/telemetry";
import { applyToDocument, effectiveHand, loadPrefs } from "./prefs/prefs";

// Apply saved preferences before the first paint (no flash of the wrong theme or text size).
const initial = loadPrefs();
applyToDocument(initial, initial.lang === "auto" ? detectLang(navigator.languages ?? [navigator.language]) : initial.lang,
  effectiveHand(initial.controlsSide, (() => {
    try { return (JSON.parse(localStorage.getItem("regain.account") ?? "null") as { patient?: { profile?: { affected_side?: string } } } | null)?.patient?.profile?.affected_side ?? null; }
    catch { return null; }
  })()));

installGlobalErrorHandlers();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
