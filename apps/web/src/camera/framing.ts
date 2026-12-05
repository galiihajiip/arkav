/**
 * Framing assistant: turns the per-frame quality gate into one calm hint and an "in position" signal. Auto-continues
 * once the person has been well framed for `holdMs`, so nobody has to reach for the screen with a weak hand.
 */
import type { QualityIssue } from "@regain/vision";
import { useCallback, useRef, useState } from "react";

export function useFraming(holdMs = 1500) {
  const [hint, setHint] = useState<QualityIssue | null>(null);
  const [framed, setFramed] = useState(false);
  const okSince = useRef<number | null>(null);
  const lastHint = useRef<{ issue: QualityIssue | null; at: number }>({ issue: null, at: 0 });

  /** Feed each frame's quality; returns true once framing has been stable long enough. */
  const push = useCallback((ok: boolean, issue: QualityIssue | null, tMs: number): boolean => {
    if (ok) {
      okSince.current ??= tMs;
      setHint(null);
      if (tMs - okSince.current >= holdMs) { setFramed(true); return true; }
      return false;
    }
    okSince.current = null;
    setFramed(false);
    // Hold a hint for at least 1.2 s so the text does not flicker.
    if (issue !== lastHint.current.issue && tMs - lastHint.current.at > 1200) {
      lastHint.current = { issue, at: tMs };
      setHint(issue);
    }
    return false;
  }, [holdMs]);

  const reset = useCallback(() => { okSince.current = null; setFramed(false); setHint(null); }, []);
  return { hint, framed, push, reset };
}
