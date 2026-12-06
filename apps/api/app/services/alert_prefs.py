"""Per-patient alert rules and quiet hours (Block 14), stored in the patient's profile (`extra.alert_prefs`).

Set by the patient or their therapist. Rules: days without practice before an "inactivity" alert, and the drop in
completed repetitions that counts as a "sudden drop". Quiet hours (WIB) hold back push notifications for non-urgent
alerts until the morning; urgent ones (red flags, BE-FAST) are always sent.
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from datetime import datetime, time, timedelta
from typing import Any

WIB = timedelta(hours=7)
HHMM = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


@dataclass(frozen=True)
class AlertPrefs:
    inactivity_days: int = 3
    drop_pct: int = 40
    quiet_start: str = "21:00"
    quiet_end: str = "07:00"

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


def prefs_of(extra: dict | None) -> AlertPrefs:
    raw = (extra or {}).get("alert_prefs") or {}
    d = AlertPrefs()
    try:
        return AlertPrefs(
            inactivity_days=min(14, max(1, int(raw.get("inactivity_days", d.inactivity_days)))),
            drop_pct=min(80, max(20, int(raw.get("drop_pct", d.drop_pct)))),
            quiet_start=raw.get("quiet_start")
            if HHMM.match(str(raw.get("quiet_start", "")))
            else d.quiet_start,
            quiet_end=raw.get("quiet_end") if HHMM.match(str(raw.get("quiet_end", ""))) else d.quiet_end,
        )
    except (TypeError, ValueError):
        return d


def _t(s: str) -> time:
    h, m = s.split(":")
    return time(int(h), int(m))


def in_quiet_hours(now_utc: datetime, p: AlertPrefs) -> bool:
    """Quiet hours in WIB; a window may cross midnight (21:00–07:00). Equal start and end means no quiet hours."""
    t = (now_utc + WIB).time()
    a, b = _t(p.quiet_start), _t(p.quiet_end)
    if a == b:
        return False
    return a <= t < b if a < b else (t >= a or t < b)


def quiet_ends_at(now_utc: datetime, p: AlertPrefs) -> datetime:
    """The next end of quiet hours (UTC), for holding a notification back."""
    local = now_utc + WIB
    end = local.replace(hour=_t(p.quiet_end).hour, minute=_t(p.quiet_end).minute, second=0, microsecond=0)
    if end <= local:
        end += timedelta(days=1)
    return end - WIB
