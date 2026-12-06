/**
 * Presentational components: no data fetching, no app state, only props → markup. Styling lives in app.css on design
 * tokens, so the UI/UX teammate can restyle without touching logic. Every component is shown in the gallery
 * (#/galeri) in every theme and text size.
 */
import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from "lucide-react";
import {
  useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";

/** Ignore a second activation within 450 ms: tremor and double taps are common after stroke. */
function useTremorGuard<E>(handler?: (e: E) => void, ms = 450) {
  const last = useRef(-Infinity);
  return handler && ((e: E) => {
    const now = performance.now();
    if (now - last.current < ms) return;
    last.current = now;
    handler(e);
  });
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: LucideIcon;
  block?: boolean;
  busy?: boolean;
}

export function Button({ variant = "secondary", icon: Icon, block, busy, children, className, onClick, disabled, ...rest }: ButtonProps) {
  const guarded = useTremorGuard(onClick);
  return (
    <button {...rest} type={rest.type ?? "button"} onClick={guarded} disabled={disabled || busy} aria-busy={busy || undefined}
      className={["btn", `btn-${variant}`, block ? "btn-block" : "", className ?? ""].join(" ").trim()}>
      {Icon && <Icon aria-hidden="true" className="btn-icon" />}
      <span>{children}</span>
    </button>
  );
}

export function LinkButton({ href, variant = "secondary", icon: Icon, block, children, onClick }: {
  href: string; variant?: Variant; icon?: LucideIcon; block?: boolean; children: ReactNode; onClick?: () => void;
}) {
  return (
    <a href={href} onClick={onClick} className={["btn", `btn-${variant}`, block ? "btn-block" : ""].join(" ")}>
      {Icon && <Icon aria-hidden="true" className="btn-icon" />}
      <span>{children}</span>
    </a>
  );
}

export interface ChoiceOption<V extends string | number> { value: V; label: ReactNode; description?: ReactNode; ariaLabel?: string }

/** Single choice as large toggle buttons (radio semantics). */
export function ChoiceGroup<V extends string | number>({ legend, options, value, onChange, columns, hint }: {
  legend: ReactNode; options: ChoiceOption<V>[]; value: V | null; onChange: (v: V) => void; columns?: 1 | 2; hint?: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset className="field">
      <legend className="field-label">{legend}</legend>
      {hint && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      <div className={`choices ${columns === 1 ? "choices-1" : ""}`} role="radiogroup" aria-describedby={hint ? `${id}-hint` : undefined}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} aria-label={o.ariaLabel}
            className="choice" onClick={() => onChange(o.value)}>
            <span className="choice-label">{o.label}</span>
            {o.description && <span className="choice-desc">{o.description}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Multiple choice as large toggle buttons. */
export function MultiChoice<V extends string>({ legend, options, value, onChange, hint, columns }: {
  legend: ReactNode; options: ChoiceOption<V>[]; value: V[]; onChange: (v: V[]) => void; hint?: ReactNode; columns?: 1 | 2;
}) {
  return (
    <fieldset className="field">
      <legend className="field-label">{legend}</legend>
      {hint && <p className="field-hint">{hint}</p>}
      <div className={`choices ${columns === 1 ? "choices-1" : ""}`}>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button key={o.value} type="button" aria-pressed={on} className="choice"
              onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}>
              <span className="choice-label">{o.label}</span>
              <span className="choice-check" aria-hidden="true">{on ? "✓" : ""}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Toggle({ label, description, checked, onChange }: {
  label: ReactNode; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="toggle-row">
      <div className="toggle-text">
        <span id={`${id}-l`} className="field-label">{label}</span>
        {description && <span id={`${id}-d`} className="field-hint">{description}</span>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-l`}
        aria-describedby={description ? `${id}-d` : undefined} className="switch" onClick={() => onChange(!checked)}>
        <span className="switch-thumb" aria-hidden="true">{checked ? "✓" : ""}</span>
      </button>
    </div>
  );
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  label: ReactNode; hint?: ReactNode; error?: ReactNode; onChange: (v: string) => void;
}
export function TextField({ label, hint, error, onChange, id: idProp, ...rest }: TextFieldProps) {
  const auto = useId();
  const id = idProp ?? auto;
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].join(" ").trim() || undefined;
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">{label}</label>
      {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      <input id={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)} {...rest} />
      {error && <p id={`${id}-err`} className="field-error" role="alert"><XCircle aria-hidden="true" />{error}</p>}
    </div>
  );
}

export function Card({ title, children, actions, tone }: { title?: ReactNode; children?: ReactNode; actions?: ReactNode; tone?: "plain" | "soft" }) {
  return (
    <section className={`card ${tone === "soft" ? "card-soft" : ""}`}>
      {title && <h2 className="card-title">{title}</h2>}
      {children}
      {actions && <div className="actions">{actions}</div>}
    </section>
  );
}

/** Page frame: one heading (focused on navigation), optional step indicator, content, sticky primary action. */
export function Page({ title, step, lead, children, primary, secondary, hero }: {
  title: ReactNode; step?: ReactNode; lead?: ReactNode; children?: ReactNode; primary?: ReactNode; secondary?: ReactNode;
  /** Brand block above the title (first screens only). */
  hero?: ReactNode;
}) {
  return (
    <div className="page">
      {hero}
      {step && <p className="page-step">{step}</p>}
      <h1 tabIndex={-1} className="page-title">{title}</h1>
      {lead && <p className="page-lead">{lead}</p>}
      <div className="page-body">{children}</div>
      {(primary || secondary) && <div className="page-actions">{primary}{secondary}</div>}
    </div>
  );
}

const BANNER_ICON: Record<string, LucideIcon> = { info: Info, ok: CheckCircle2, warning: AlertTriangle, error: XCircle };
/** Status message: colour is never the only signal (icon + text). */
export function Banner({ tone = "info", title, children, action, live }: {
  tone?: "info" | "ok" | "warning" | "error"; title?: ReactNode; children?: ReactNode; action?: ReactNode; live?: boolean;
}) {
  const Icon = BANNER_ICON[tone]!;
  return (
    <div className={`banner banner-${tone}`} role={tone === "error" ? "alert" : live ? "status" : undefined}>
      <Icon aria-hidden="true" className="banner-icon" />
      <div className="banner-body">
        {title && <p className="banner-title">{title}</p>}
        {children && <div>{children}</div>}
        {action && <div className="banner-action">{action}</div>}
      </div>
    </div>
  );
}

/** Audio level / progress bar with an accessible value. */
export function Meter({ label, value, max = 1, valueText }: { label: string; value: number; max?: number; valueText?: string }) {
  const pct = Math.max(0, Math.min(1, value / max));
  return (
    <div className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Number(value.toFixed(2))}
      aria-valuetext={valueText}>
      <div className="meter-fill" style={{ width: `${pct * 100}%` }} />
    </div>
  );
}

export function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export function Empty({ icon: Icon, title, children }: { icon?: LucideIcon; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      {Icon && <Icon aria-hidden="true" className="empty-icon" />}
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return <p className="loading" role="status" aria-live="polite"><span className="spinner" aria-hidden="true" />{label}</p>;
}

/** Confirmation for destructive actions only (elsewhere prefer undo). Uses the native <dialog> for focus trapping. */
export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, onConfirm, onCancel, danger }: {
  open: boolean; title: ReactNode; children?: ReactNode; confirmLabel: string; cancelLabel: string;
  onConfirm: () => void; onCancel: () => void; danger?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  if (ref.current) {
    if (open && !ref.current.open) ref.current.showModal();
    if (!open && ref.current.open) ref.current.close();
  }
  return (
    <dialog ref={(el) => { ref.current = el; if (el && open && !el.open) el.showModal(); }} className="dialog"
      onCancel={(e) => { e.preventDefault(); onCancel(); }} aria-labelledby="dlg-title">
      <h2 id="dlg-title" className="card-title">{title}</h2>
      {children}
      <div className="actions">
        <Button variant={danger ? "danger" : "primary"} block onClick={onConfirm}>{confirmLabel}</Button>
        <Button block onClick={onCancel}>{cancelLabel}</Button>
      </div>
    </dialog>
  );
}
