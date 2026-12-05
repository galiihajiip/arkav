/** Language, text size, theme, voice and controls side: shared by onboarding and Settings. Changes apply instantly. */
import { TEXT_SCALES, type TextScale } from "@regain/ui-tokens";
import { usePrefs, useT } from "../app/context";
import { tts } from "../audio/tts";
import { voiceSupported } from "../audio/voice";
import { ChoiceGroup, Toggle } from "../components/ui";

export function DisplaySettings({ voiceCommands = true }: { voiceCommands?: boolean }) {
  const { t, lang } = useT();
  const { prefs, update } = usePrefs();
  return (
    <>
      <ChoiceGroup legend={t("settings.language")} value={prefs.lang} onChange={(v) => update({ lang: v })} options={[
        { value: "auto", label: t("settings.auto"), description: t("settings.langAutoDesc") },
        { value: "id", label: "Bahasa Indonesia" }, { value: "en", label: "English" },
      ]} />
      <ChoiceGroup<"auto" | TextScale> legend={t("settings.textSize")} hint={t("settings.textSizeHint")}
        value={prefs.textAuto ? "auto" : prefs.textScale}
        onChange={(v) => update(v === "auto" ? { textAuto: true } : { textAuto: false, textScale: v })}
        options={[
          { value: "auto", label: t("settings.auto"), description: t("settings.textAutoDesc") },
          ...TEXT_SCALES.map((s) => ({ value: s, label: <span style={{ fontSize: `${1.25 * s}rem` }}>Aa</span>,
            ariaLabel: `${Math.round(20 * s)} px`, description: `${Math.round(20 * s)} px` })),
        ]} />
      <ChoiceGroup legend={t("settings.theme")} value={prefs.theme} onChange={(v) => update({ theme: v })} options={[
        { value: "system", label: t("theme.system") }, { value: "light", label: t("theme.light") },
        { value: "dark", label: t("theme.dark") }, { value: "contrast", label: t("theme.contrast") },
      ]} />
      <Toggle label={t("settings.voice")} description={tts.supported ? t("settings.voiceDesc") : t("settings.voiceUnsupported")}
        checked={prefs.voice} onChange={(v) => { update({ voice: v }); if (v) tts.speak(t("settings.voiceSample"), lang); }} />
      {voiceCommands && (
        <Toggle label={t("settings.voiceCommands")} description={voiceSupported() ? t("settings.voiceCommandsDesc") : t("settings.voiceCommandsUnsupported")}
          checked={prefs.voiceCommands && voiceSupported()} onChange={(v) => update({ voiceCommands: v })} />
      )}
      <ChoiceGroup legend={t("settings.controls")} hint={t("settings.controlsHint")} value={prefs.controlsSide}
        onChange={(v) => update({ controlsSide: v })} options={[
          { value: "auto", label: t("settings.auto"), description: t("settings.controlsAutoDesc") },
          { value: "left", label: t("settings.controlsLeft") }, { value: "right", label: t("settings.controlsRight") },
        ]} />
    </>
  );
}
