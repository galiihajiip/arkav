/**
 * M13 communication board (AAC): one tap on a big picture tile speaks a short message (Indonesian or English), even when
 * voice guidance is off. Families can add and hide tiles. Optional voice: say a word ("haus") and the board speaks the
 * tile clearly. Works offline (stored on the device; synced to the patient's profile when signed in).
 */
import { api, unwrap } from "@regain/api-client";
import { Mic, Pencil, Plus, RotateCcw, Volume2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth, useT } from "../app/context";
import { beep } from "../audio/beep";
import { tts } from "../audio/tts";
import { listen, voiceSupported } from "../audio/voice";
import { Banner, Button, Card, Page, TextField } from "../components/ui";
import {
  addTile, boardTiles, EMOJI_CHOICES, EMPTY_CONFIG, loadConfig, matchSpoken, removeTile, restoreDefaults, saveConfig, type AacConfig, type AacTile,
} from "../tools/aac";

let saving: Promise<void> = Promise.resolve();
const DIRTY = (owner: string) => `regain.aac.dirty.${owner}`;

/** Copy the board to the patient's profile: one save at a time, in order; marked "not yet sent" until it succeeds,
 * and sent with keepalive so closing or reloading the app right after an edit does not lose it. */
function pushBoard(patientId: string, cfg: AacConfig) {
  localStorage.setItem(DIRTY(patientId), "1");
  const body = { extra: { aac: { custom: cfg.custom.slice(0, 20), hidden: cfg.hidden } } };
  saving = saving.then(() => api.PATCH("/api/v1/patients/{patient_id}/profile", { params: { path: { patient_id: patientId } }, body, keepalive: true })
    .then(unwrap).then(() => localStorage.removeItem(DIRTY(patientId))).catch(() => undefined));
}

export function AacScreen() {
  const { t, lang } = useT();
  const { user, patient } = useAuth();
  const owner = user?.id ?? "guest";
  const [cfg, setCfg] = useState<AacConfig>(() => loadConfig(owner));
  const [last, setLast] = useState<AacTile | null>(null);
  const [editing, setEditing] = useState(false);
  const [newText, setNewText] = useState("");
  const [newEmoji, setNewEmoji] = useState<string>(EMOJI_CHOICES[0]);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const tiles = useMemo(() => boardTiles(cfg), [cfg]);

  // A board saved in the patient's profile (another device) is used when this device has none yet.
  useEffect(() => {
    const remote = (patient?.profile.extra as { aac?: AacConfig } | undefined)?.aac;
    const local = loadConfig(owner);
    if (remote && local.custom.length === 0 && local.hidden.length === 0) setCfg({ ...EMPTY_CONFIG, ...remote });
    else setCfg(local);
    // A change made just before the app was closed may not have reached the server: send it now.
    if (user?.role === "patient" && localStorage.getItem(DIRTY(owner))) pushBoard(user.id, local);
  }, [owner, patient?.profile.extra, user?.role, user?.id]);

  function update(next: AacConfig) {
    setCfg(next);
    saveConfig(owner, next);
    if (user?.role === "patient") {
      // Best effort: the board works from the device; the copy in the profile only helps on a new device.
      // One save at a time, in order, so a slower earlier save never overwrites a later change.
      pushBoard(user.id, next);
    }
  }

  function speak(tile: AacTile) {
    setLast(tile);
    const text = tile.text[lang];
    if (tile.urgent) { beep(880, 180, 0.3); setTimeout(() => tts.speak(`${text}. ${text}.`, lang, { force: true }), 250); }
    else tts.speak(text, lang, { force: true });
  }

  function startListening() {
    setHeard(null); setListening(true);
    const l = listen(lang, {
      onHeard: (txt, final) => {
        setHeard(txt);
        if (!final) return;
        const m = matchSpoken(txt, tiles, lang);
        if (m) speak(m);
        l.stop(); setListening(false);
      },
      onCommand: () => undefined,
      onError: () => setListening(false),
    });
    setTimeout(() => { l.stop(); setListening(false); }, 8000);
  }

  return (
    <Page title={t("aac.title")} lead={t("aac.lead")}>
      <div className="aac-last" aria-live="assertive" data-testid="aac-last">
        {last ? <><span className="aac-last-emoji" aria-hidden="true">{last.emoji}</span> <span>{last.text[lang]}</span>
          <Button icon={Volume2} onClick={() => speak(last)}>{t("aac.repeat")}</Button></> : <span className="muted">{t("aac.tapHint")}</span>}
      </div>
      <div className="aac-grid" data-testid="aac-grid">
        {tiles.map((tile) => (
          <div key={tile.id} className="aac-cell">
            <button type="button" className={`aac-tile${tile.urgent ? " aac-urgent" : ""}`} onClick={() => speak(tile)} data-testid="aac-tile" data-id={tile.id}>
              <span className="aac-emoji" aria-hidden="true">{tile.emoji}</span>
              <span className="aac-text">{tile.text[lang]}</span>
            </button>
            {editing && (
              <button type="button" className="aac-remove" onClick={() => update(removeTile(cfg, tile.id))} aria-label={t("aac.remove", { text: tile.text[lang] })}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="actions-inline">
        {voiceSupported()
          ? <Button icon={Mic} onClick={startListening} disabled={listening}>{listening ? t("aac.listening") : t("aac.speak")}</Button>
          : <p className="muted">{t("aac.noVoice")}</p>}
        <Button icon={Pencil} onClick={() => setEditing(!editing)} aria-pressed={editing}>{t(editing ? "aac.doneEditing" : "aac.edit")}</Button>
      </div>
      {heard && <p className="muted" aria-live="polite">{t("voice.heard", { text: heard })}</p>}
      {!tts.supported && <Banner tone="warning">{t("aac.noTts")}</Banner>}
      {editing && (
        <Card title={t("aac.addTitle")} tone="soft">
          <TextField label={t("aac.addText")} value={newText} onChange={setNewText} maxLength={80} />
          <fieldset className="aac-emoji-pick">
            <legend className="field-label">{t("aac.addPicture")}</legend>
            {EMOJI_CHOICES.map((e) => (
              <button key={e} type="button" className={`aac-emoji-choice${e === newEmoji ? " selected" : ""}`} aria-pressed={e === newEmoji} onClick={() => setNewEmoji(e)}>
                <span aria-hidden="true">{e}</span><span className="sr-only">{t("aac.picture", { e })}</span>
              </button>
            ))}
          </fieldset>
          <div className="actions-inline">
            <Button variant="primary" icon={Plus} disabled={!newText.trim()} onClick={() => { update(addTile(cfg, newEmoji, newText)); setNewText(""); }}>{t("aac.add")}</Button>
            <Button icon={RotateCcw} onClick={() => update(restoreDefaults(cfg))}>{t("aac.restore")}</Button>
          </div>
          <p className="muted">{t("aac.familyNote")}</p>
        </Card>
      )}
    </Page>
  );
}
