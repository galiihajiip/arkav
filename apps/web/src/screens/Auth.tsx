import { ApiError } from "@regain/api-client";
import { Eye, EyeOff, LogIn, Play, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth, useT } from "../app/context";
import { href, navigate } from "../app/router";
import { Logo } from "../components/Logo";
import { Banner, Button, ChoiceGroup, LinkButton, Page, TextField } from "../components/ui";

/** Brand block at the top of the first screens: the wordmark and the tagline. */
function Hero({ big }: { big?: boolean }) {
  const { t } = useT();
  return (
    <div className={`hero ${big ? "hero-big" : ""}`} data-testid="hero">
      <Logo height={big ? 64 : 40} label="REGAIN" />
      {big && <p className="hero-tag">{t("brand.tagline")}</p>}
    </div>
  );
}

export function WelcomeScreen() {
  const { t } = useT();
  return (
    <Page hero={<Hero big />} title={t("welcome.title")} lead={t("welcome.lead")}
      primary={<LinkButton variant="primary" block icon={UserPlus} href={href("register")}>{t("welcome.create")}</LinkButton>}
      secondary={<LinkButton block icon={LogIn} href={href("login")}>{t("welcome.login")}</LinkButton>}>
      <ul className="bullets">
        <li>{t("welcome.point1")}</li>
        <li>{t("welcome.point2")}</li>
        <li>{t("welcome.point3")}</li>
      </ul>
      <Banner tone="info" title={t("welcome.tryTitle")}
        action={<LinkButton icon={Play} href={href("exercise")}>{t("welcome.try")}</LinkButton>}>
        {t("welcome.tryBody")}
      </Banner>
      <p className="muted">{t("common.notMedical")}</p>
    </Page>
  );
}

function errorKey(e: unknown): string {
  return e instanceof ApiError ? e.messageKey : "errors.unexpected_response";
}

function PasswordField({ value, onChange, autoComplete, error }: {
  value: string; onChange: (v: string) => void; autoComplete: string; error?: string;
}) {
  const { t } = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="password">
      <TextField label={t("auth.password")} hint={autoComplete === "new-password" ? t("auth.passwordHint") : undefined}
        type={show ? "text" : "password"} value={value} onChange={onChange} autoComplete={autoComplete} required minLength={autoComplete === "new-password" ? 8 : 1}
        error={error} />
      <Button icon={show ? EyeOff : Eye} onClick={() => setShow(!show)} aria-pressed={show}>{t(show ? "auth.hidePassword" : "auth.showPassword")}</Button>
    </div>
  );
}

export function LoginScreen() {
  const { t, tAny } = useT();
  const { login } = useAuth();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await login(id.trim(), pw); navigate("home"); } catch (x) { setErr(errorKey(x)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      <Page hero={<Hero />} title={t("auth.loginTitle")} lead={t("auth.loginLead")}
        primary={<Button variant="primary" block type="submit" busy={busy} icon={LogIn}>{t(busy ? "common.wait" : "auth.loginButton")}</Button>}
        secondary={<LinkButton block href={href("register")}>{t("auth.noAccount")}</LinkButton>}>
        {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
        <TextField label={t("auth.login")} hint={t("auth.loginHint")} value={id} onChange={setId} autoComplete="username"
          inputMode="email" autoCapitalize="none" spellCheck={false} required />
        <PasswordField value={pw} onChange={setPw} autoComplete="current-password" />
      </Page>
    </form>
  );
}

type Role = "patient" | "caregiver" | "therapist";

export function RegisterScreen() {
  const { t, tAny } = useT();
  const { register } = useAuth();
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const fe: Record<string, string> = {};
    if (!role) fe.role = t("auth.err.role");
    if (!name.trim()) fe.name = t("auth.err.name");
    if (!contact.trim()) fe.contact = t("auth.err.contact");
    if (pw.length < 8) fe.pw = t("auth.err.password");
    setFieldErr(fe);
    if (Object.keys(fe).length || !role) return;
    setBusy(true); setErr(null);
    const isEmail = contact.includes("@");
    try {
      await register({ role, display_name: name.trim(), password: pw, ...(isEmail ? { email: contact.trim() } : { phone: contact.trim() }) });
      navigate(role === "patient" ? "onboarding" : "link");
    } catch (x) {
      if (x instanceof ApiError && x.code === "validation_error" && x.details.some((d) => (d.loc ?? []).includes("phone") || (d.loc ?? []).includes("email"))) {
        setFieldErr({ contact: t("auth.err.contactInvalid") });
      } else setErr(errorKey(x));
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Page hero={<Hero />} title={t("auth.registerTitle")} lead={t("auth.registerLead")}
        primary={<Button variant="primary" block type="submit" busy={busy} icon={UserPlus}>{t(busy ? "common.wait" : "auth.registerButton")}</Button>}
        secondary={<LinkButton block href={href("login")}>{t("auth.haveAccount")}</LinkButton>}>
        {err && <Banner tone="error">{tAny(err, "errors.unexpected_response")}</Banner>}
        <ChoiceGroup legend={t("auth.role")} value={role} onChange={setRole} columns={1} options={[
          { value: "patient", label: t("role.patient"), description: t("role.patient.desc") },
          { value: "caregiver", label: t("role.caregiver"), description: t("role.caregiver.desc") },
          { value: "therapist", label: t("role.therapist"), description: t("role.therapist.desc") },
        ]} />
        {fieldErr.role && <p className="field-error" role="alert">{fieldErr.role}</p>}
        <TextField label={t("auth.name")} value={name} onChange={setName} autoComplete="name" error={fieldErr.name} required />
        <TextField label={t("auth.login")} hint={t("auth.loginHint")} value={contact} onChange={setContact} autoComplete="username"
          inputMode="email" autoCapitalize="none" spellCheck={false} error={fieldErr.contact} required />
        <PasswordField value={pw} onChange={setPw} autoComplete="new-password" error={fieldErr.pw} />
        <p className="muted">{t("auth.privacy")}</p>
      </Page>
    </form>
  );
}
