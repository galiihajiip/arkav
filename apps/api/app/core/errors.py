"""One error format for every failure: {"error": {"code", "message_key", "details", "request_id"}}.

`code` is a stable machine code (enumerated in the OpenAPI schema, so the generated TS client knows every value);
`message_key` is the i18n key the PWA shows in the user's language (`errors.<code>`). Validation details never echo
the submitted input (it may contain passwords or health data).
"""

from __future__ import annotations

from enum import StrEnum
from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

log = structlog.get_logger()


class ErrorCode(StrEnum):
    validation_error = "validation_error"
    not_authenticated = "not_authenticated"
    invalid_credentials = "invalid_credentials"
    account_exists = "account_exists"
    forbidden = "forbidden"
    csrf_origin = "csrf_origin"
    not_found = "not_found"
    patient_not_found = "patient_not_found"
    method_not_allowed = "method_not_allowed"
    conflict = "conflict"
    consent_required = "consent_required"
    invite_invalid = "invite_invalid"
    invite_role_mismatch = "invite_role_mismatch"
    already_linked = "already_linked"
    exercise_unknown = "exercise_unknown"
    rate_limited = "rate_limited"
    payload_too_large = "payload_too_large"
    queue_unavailable = "queue_unavailable"
    report_not_ready = "report_not_ready"
    internal_error = "internal_error"


class ErrorDetail(BaseModel):
    loc: list[str | int] = []
    type: str
    msg: str


class ErrorInfo(BaseModel):
    code: ErrorCode
    message_key: str
    details: list[ErrorDetail] = []
    request_id: str | None = None


class ErrorBody(BaseModel):
    error: ErrorInfo


class AppError(Exception):
    def __init__(
        self,
        status: int,
        code: ErrorCode,
        details: list[dict[str, Any]] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(code.value)
        self.status, self.code, self.details, self.headers = status, code, details or [], headers


def error_response(
    request: Request | None,
    status: int,
    code: ErrorCode,
    details: list[dict[str, Any]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    rid = getattr(request.state, "request_id", None) if request is not None else None
    body = ErrorBody(
        error=ErrorInfo(
            code=code,
            message_key=f"errors.{code.value}",
            details=[ErrorDetail(**d) for d in (details or [])],
            request_id=rid,
        )
    )
    return JSONResponse(status_code=status, content=body.model_dump(mode="json"), headers=headers)


_HTTP_CODES = {
    401: ErrorCode.not_authenticated,
    403: ErrorCode.forbidden,
    404: ErrorCode.not_found,
    405: ErrorCode.method_not_allowed,
    409: ErrorCode.conflict,
    413: ErrorCode.payload_too_large,
    429: ErrorCode.rate_limited,
}


def install(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request: Request, exc: AppError):
        return error_response(request, exc.status, exc.code, exc.details, exc.headers)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException):
        code = _HTTP_CODES.get(
            exc.status_code,
            ErrorCode.internal_error if exc.status_code >= 500 else ErrorCode.validation_error,
        )
        return error_response(request, exc.status_code, code, headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def _validation_error(request: Request, exc: RequestValidationError):
        details = [
            {
                "loc": [p for p in e.get("loc", ()) if isinstance(p, str | int)],
                "type": str(e.get("type", "value_error")),
                "msg": str(e.get("msg", ""))[:200],
            }
            for e in exc.errors()[:50]
        ]
        return error_response(request, 422, ErrorCode.validation_error, details)


# Shared OpenAPI response docs, so the generated client types error bodies.
ERROR_RESPONSES: dict[int | str, dict[str, Any]] = {
    status: {"model": ErrorBody} for status in (400, 401, 403, 404, 409, 413, 422, 429, 503)
}
