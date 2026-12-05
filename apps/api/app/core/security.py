"""Passwords (argon2id), opaque session tokens, invite codes, identifier normalisation."""

from __future__ import annotations

import asyncio
import hashlib
import re
import secrets
from functools import lru_cache

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.config import get_settings


@lru_cache
def _hasher() -> PasswordHasher:
    s = get_settings()
    return PasswordHasher(
        time_cost=s.argon2_time_cost, memory_cost=s.argon2_memory_kib, parallelism=s.argon2_parallelism
    )


async def hash_password(password: str) -> str:
    return await asyncio.to_thread(_hasher().hash, password)


async def verify_password(password_hash: str, password: str) -> bool:
    def _verify() -> bool:
        try:
            return _hasher().verify(password_hash, password)
        except (VerificationError, InvalidHashError):
            return False

    return await asyncio.to_thread(_verify)


_DUMMY: str | None = None


async def burn_time(password: str) -> None:
    """Equalise timing when the account does not exist (no user enumeration through response time)."""
    global _DUMMY
    if _DUMMY is None:
        _DUMMY = await hash_password("regain-timing-dummy")
    await verify_password(_DUMMY, password)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# Invite codes: 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as "ABCD-EFGH".
_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def new_invite_code() -> str:
    raw = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(8))
    return f"{raw[:4]}-{raw[4:]}"


def normalise_invite_code(code: str) -> str:
    raw = re.sub(r"[^A-Za-z0-9]", "", code).upper()
    return f"{raw[:4]}-{raw[4:]}"


def normalise_phone(phone: str) -> str | None:
    """Indonesian-first E.164 normalisation: 0812… / 62812… / +62 812… → +62812…; other +CC numbers kept."""
    digits = re.sub(r"[^\d+]", "", phone.strip())
    if digits.startswith("+"):
        digits = "+" + re.sub(r"\D", "", digits[1:])
    elif digits.startswith("62"):
        digits = "+" + digits
    elif digits.startswith("0"):
        digits = "+62" + digits[1:]
    else:
        return None
    return digits if re.fullmatch(r"\+\d{8,15}", digits) else None


def looks_like_email(value: str) -> bool:
    return "@" in value
