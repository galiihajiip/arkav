/**
 * Error boundary (Block 16): a crash in one screen shows a plain bilingual card with "try again" / "home" instead of a
 * white page; the shell (top bar with Emergency, navigation) stays. Crashes are reported to the API logs.
 */
import { AlertTriangle, Home, Phone, RefreshCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { useT } from "../app/context";
import { href } from "../app/router";
import { isChunkError, reportClientError } from "../app/telemetry";
import { Banner, Button, LinkButton, Page } from "./ui";

function Fallback({ chunk, onRetry }: { chunk: boolean; onRetry: () => void }) {
  const { t } = useT();
  return (
    <Page title={t("boundary.title")}
      primary={chunk
        ? <Button variant="primary" block icon={RefreshCw} onClick={() => location.reload()}>{t("boundary.reload")}</Button>
        : <Button variant="primary" block icon={RefreshCw} onClick={onRetry}>{t("boundary.retry")}</Button>}
      secondary={<LinkButton block icon={Home} href={href("home")}>{t("common.toHome")}</LinkButton>}>
      <div data-testid="error-boundary">
        <Banner tone="error" title={t("boundary.title")}>
          <p><AlertTriangle aria-hidden="true" className="inline-icon" /> {t(chunk ? "boundary.chunk" : "boundary.body")}</p>
        </Banner>
        <LinkButton variant="danger" block icon={Phone} href={href("emergency")}>{t("nav.emergency")}</LinkButton>
      </div>
    </Page>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };
  static getDerivedStateFromError(error: unknown) { return { error }; }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    const e = error as Error;
    reportClientError(isChunkError(error) ? "chunk" : "boundary", { message: e?.message ?? String(error), stack: `${e?.stack ?? ""}\n${info.componentStack ?? ""}` });
  }
  render() {
    if (this.state.error) return <Fallback chunk={isChunkError(this.state.error)} onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}
