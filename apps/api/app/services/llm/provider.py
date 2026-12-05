"""LLM providers behind one small interface. The coach works fully with `OffProvider`; the LLM only rewords.

- `AnthropicProvider`: Claude through the official SDK (server-side; the key never reaches the browser).
- `MockProvider`: deterministic, for tests and the CI evaluation; can be told to misbehave to test the output filter.
- `OffProvider`: no LLM at all (the default until an operator configures one).
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Protocol

import structlog

from app.config import get_settings

log = structlog.get_logger()

# USD per million tokens (input, output). Keep in step with the provider's price list.
PRICES = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-haiku-5-5": (0.10, 0.50),
}


@dataclass
class LlmResult:
    text: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    latency_ms: int = 0
    ok: bool = True
    error: str | None = None  # why it failed (then text is empty and the caller falls back)

    @property
    def cost_usd(self) -> float:
        p_in, p_out = PRICES.get(self.model, (4.0, 20.0))
        return round((self.input_tokens * p_in + self.output_tokens * p_out) / 1_000_000, 6)


class LlmProvider(Protocol):
    name: str

    async def generate(self, system: str, user: str, max_tokens: int = 600) -> LlmResult: ...


class OffProvider:
    name = "off"

    async def generate(self, system: str, user: str, max_tokens: int = 600) -> LlmResult:
        return LlmResult("", "", ok=False, error="disabled")


class MockProvider:
    """Echoes a short, safe answer built from the request (or a configured unsafe one, to test the filter)."""

    name = "mock"

    def __init__(self, reply: str | None = None, fail: str | None = None):
        self.reply, self.fail = reply, fail
        self.calls: list[tuple[str, str]] = []

    async def generate(self, system: str, user: str, max_tokens: int = 600) -> LlmResult:
        self.calls.append((system, user))
        if self.fail:
            return LlmResult("", "mock", ok=False, error=self.fail)
        if self.reply is not None:
            return LlmResult(self.reply, "mock", 100, 40)
        # Cite the first passage id given in the request, like the real prompt asks.
        cite = ""
        if "[" in user:
            start = user.index("[")
            cite = " " + user[start : user.index("]", start) + 1]
        return LlmResult(f"Ringkasan singkat yang aman.{cite}", "mock", 100, 40)


class AnthropicProvider:
    """Claude via the official Anthropic SDK (async). Short replies at low effort; refusals fall back to templates."""

    name = "anthropic"

    def __init__(self, model: str, effort: str = "low", timeout_s: float = 20.0):
        import anthropic

        self.model, self.effort = model, effort
        self._anthropic = anthropic
        self.client = anthropic.AsyncAnthropic(timeout=timeout_s, max_retries=1)

    async def generate(self, system: str, user: str, max_tokens: int = 600) -> LlmResult:
        a = self._anthropic
        t0 = time.perf_counter()
        try:
            # Server-side fallbacks: if the model declines on a safety classifier, the API reruns the request on a
            # fallback model chosen by refusal category; a final refusal still comes back as stop_reason "refusal".
            r = await self.client.beta.messages.create(
                model=self.model,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": user}],
                output_config={"effort": self.effort},
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except a.RateLimitError as e:
            return LlmResult("", self.model, ok=False, error=f"rate_limited:{e.status_code}")
        except a.APIConnectionError:
            return LlmResult("", self.model, ok=False, error="connection")
        except a.APIStatusError as e:
            log.warning("llm.api_error", status=e.status_code)
            return LlmResult("", self.model, ok=False, error=f"status:{e.status_code}")
        ms = int((time.perf_counter() - t0) * 1000)
        usage = r.usage
        res = LlmResult("", r.model or self.model, usage.input_tokens or 0, usage.output_tokens or 0, ms)
        if r.stop_reason == "refusal":
            res.ok, res.error = False, "refusal"
            return res
        res.text = "".join(b.text for b in r.content if b.type == "text").strip()
        if not res.text:
            res.ok, res.error = False, f"empty:{r.stop_reason}"
        return res


_provider: LlmProvider | None = None


def get_provider() -> LlmProvider:
    global _provider
    if _provider is None:
        s = get_settings()
        if s.llm_provider == "anthropic":
            _provider = AnthropicProvider(s.llm_model, s.llm_effort, s.llm_timeout_s)
        elif s.llm_provider == "mock":
            _provider = MockProvider()
        else:
            _provider = OffProvider()
    return _provider


def set_provider(p: LlmProvider | None) -> None:
    """Tests swap the provider."""
    global _provider
    _provider = p
