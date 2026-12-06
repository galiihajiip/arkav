/**
 * Component gallery (our Storybook equivalent, ADR-0010): every presentational component in its states, rendered with
 * the live theme and text size. Switch them at the top; Playwright screenshots this page in every theme × text size
 * (e2e/gallery.spec.ts). The UI/UX teammate restyles against this page.
 */
import { TEXT_SCALES, palettes, THEMES } from "@regain/ui-tokens";
import { Camera, Phone, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { usePrefs, useT } from "../app/context";
import { Logo, LogoMark } from "../components/Logo";
import {
  Banner, Button, Card, ChoiceGroup, ConfirmDialog, Empty, Loading, Meter, MultiChoice, Page, Stat, TextField, Toggle,
} from "../components/ui";

export function GalleryScreen() {
  const { t } = useT();
  const { prefs, update } = usePrefs();
  const [choice, setChoice] = useState<string | null>("a");
  const [multi, setMulti] = useState<string[]>(["hand"]);
  const [on, setOn] = useState(true);
  const [text, setText] = useState("");
  const [dlg, setDlg] = useState(false);
  return (
    <Page title={t("gallery.title")} step={t("onb.step", { n: 2, total: 7 })} lead={t("gallery.lead")}
      primary={<Button variant="primary" block icon={Play}>{t("home.start")}</Button>}
      secondary={<Button block>{t("common.back")}</Button>}>
      <Card title="Logo">
        <div className="gallery-logos" data-testid="gallery-logos">
          <Logo height={56} label="REGAIN" />
          <Logo height={28} />
          <LogoMark size={48} />
          <span className="gallery-logo-dark"><Logo height={40} tone="white" /></span>
        </div>
        <p className="muted">Wordmark (theme colour) · small · monogram · always-dark surface (camera stage).</p>
      </Card>
      <Card title={t("gallery.controls")} tone="soft">
        <ChoiceGroup legend={t("settings.theme")} value={prefs.theme} onChange={(v) => update({ theme: v })}
          options={(["system", ...THEMES] as const).map((x) => ({ value: x, label: x }))} />
        <ChoiceGroup legend={t("settings.textSize")} value={prefs.textAuto ? 0 : prefs.textScale}
          onChange={(v) => update(v === 0 ? { textAuto: true } : { textAuto: false, textScale: v as (typeof TEXT_SCALES)[number] })}
          options={[{ value: 0, label: "auto" }, ...TEXT_SCALES.map((s) => ({ value: s, label: `${Math.round(20 * s)} px` }))]} />
      </Card>
      <Card title="Button">
        <div className="actions">
          <Button variant="primary" icon={Play}>Primary</Button>
          <Button icon={Camera}>Secondary</Button>
          <Button variant="danger" icon={Phone}>Danger</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="primary" busy>Busy</Button>
          <Button disabled>Disabled</Button>
        </div>
        <Button variant="primary" block>Block</Button>
      </Card>
      <Card title="ChoiceGroup / MultiChoice / Toggle">
        <ChoiceGroup legend="ChoiceGroup" hint="Hint text" value={choice} onChange={setChoice}
          options={[{ value: "a", label: "Option A", description: "Description" }, { value: "b", label: "Option B" }, { value: "c", label: "Option C" }]} />
        <MultiChoice legend="MultiChoice" value={multi} onChange={setMulti}
          options={[{ value: "hand", label: t("impairment.hand") }, { value: "speech", label: t("impairment.speech") }]} />
        <Toggle label="Toggle" description="Description" checked={on} onChange={setOn} />
      </Card>
      <Card title="TextField">
        <TextField label="Label" hint="Hint" value={text} onChange={setText} />
        <TextField label="With error" value="x" onChange={() => undefined} error={t("auth.err.contactInvalid")} />
      </Card>
      <Card title="Banner">
        <Banner tone="info" title="Info">{t("outbox.body")}</Banner>
        <Banner tone="ok" title="OK">{t("ex.savedQueued")}</Banner>
        <Banner tone="warning" title="Warning">{t("offline.body")}</Banner>
        <Banner tone="error" title="Error" action={<Button>{t("common.tryAgain")}</Button>}>{t("errors.network_error")}</Banner>
      </Card>
      <Card title="Meter / Stat / Empty / Loading">
        <Meter label="Meter" value={0.6} />
        <div className="stats"><Stat label={t("home.days")} value="4" /><Stat label={t("home.reps")} value="120" hint="+12" /></div>
        <Empty title={t("progress.empty")} />
        <Loading label={t("common.loading")} />
      </Card>
      <Card title="ConfirmDialog">
        <Button variant="danger" icon={Trash2} onClick={() => setDlg(true)}>Open</Button>
        <ConfirmDialog open={dlg} danger title={t("settings.deleteTitle")} confirmLabel={t("settings.deleteConfirm")} cancelLabel={t("common.cancel")}
          onConfirm={() => setDlg(false)} onCancel={() => setDlg(false)}><p>{t("settings.deleteBody")}</p></ConfirmDialog>
      </Card>
      <Card title="Palette">
        <div className="swatches">
          {THEMES.map((th) => (
            <div key={th} className="swatch-col">
              <p className="field-label">{th}</p>
              {Object.entries(palettes[th]).map(([k, v]) => (
                <div key={k} className="swatch"><span style={{ background: v }} aria-hidden="true" /><code>{k}</code></div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </Page>
  );
}
