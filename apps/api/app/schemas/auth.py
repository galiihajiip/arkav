from __future__ import annotations

import uuid
from typing import Literal

from pydantic import EmailStr, Field, model_validator

from app.models.enums import Role
from app.schemas.common import Out, Strict


class Preferences(Strict):
    """Mirrors the PWA settings (apps/web/src/App.tsx). text_scale 0.9–1.6 ⇒ 18–32 px body text."""

    lang: Literal["auto", "id", "en"] = "auto"
    text_scale: float = Field(1.0, ge=0.9, le=1.6)
    theme: Literal["system", "light", "dark", "contrast"] = "system"
    voice: bool = True


class PreferencesPatch(Strict):
    lang: Literal["auto", "id", "en"] | None = None
    text_scale: float | None = Field(None, ge=0.9, le=1.6)
    theme: Literal["system", "light", "dark", "contrast"] | None = None
    voice: bool | None = None


Password = Field(
    min_length=8, max_length=128, description="NIST SP 800-63B: length only, no composition rules"
)


class RegisterIn(Strict):
    role: Literal["patient", "caregiver", "therapist"]
    display_name: str = Field(min_length=1, max_length=80)
    email: EmailStr | None = None
    phone: str | None = Field(None, max_length=32)
    password: str = Password
    preferences: Preferences = Preferences()
    transport: Literal["cookie", "bearer"] = "cookie"

    @model_validator(mode="after")
    def _one_identifier(self) -> RegisterIn:
        if not self.email and not self.phone:
            raise ValueError("email or phone is required")
        return self


class LoginIn(Strict):
    login: str = Field(min_length=3, max_length=254, description="Email or phone number")
    password: str = Field(min_length=1, max_length=128)
    transport: Literal["cookie", "bearer"] = "cookie"


class UserOut(Out):
    id: uuid.UUID
    role: Role
    display_name: str
    email: str | None
    phone: str | None
    preferences: Preferences
    verified: bool
    is_synthetic: bool


class AuthOut(Strict):
    user: UserOut
    token: str | None = Field(None, description="Only for transport=bearer (scripts, native shells)")


class MePatch(Strict):
    display_name: str | None = Field(None, min_length=1, max_length=80)
    preferences: PreferencesPatch | None = None


class PasswordChangeIn(Strict):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Password


class DeleteAccountIn(Strict):
    password: str = Field(min_length=1, max_length=128)
    confirm: Literal["DELETE"]
