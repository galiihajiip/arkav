import uuid
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app import db
from app.api import admin, auth, care, catalog, coach, demo, patients, progress, system, training
from app.config import get_settings
from app.core import errors, ratelimit
from app.core.errors import ErrorCode, error_response
from app.logging import configure
from app.services import queue

log = structlog.get_logger()
UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure(get_settings().log_level)
    db.engine()
    log.info("api.start", env=get_settings().env)
    yield
    await queue.close()
    await ratelimit.close()
    await db.dispose()


def _origin_ok(request: Request, allowed: list[str]) -> bool:
    """CSRF defence for cookie sessions: browsers send Origin on cross-site unsafe requests. It must be our own site
    (the Host the request came in on — e.g. https://localhost or https://<LAN IP> via Caddy) or a configured origin."""
    origin = request.headers.get("origin")
    if origin is None or (origin == "null" and "authorization" in request.headers):
        return True  # non-browser clients (bearer tokens, scripts) send no Origin
    if origin in allowed:
        return True
    host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    return urlsplit(origin).netloc == host


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(
        title="REGAIN API",
        version=s.version,
        lifespan=lifespan,
        docs_url="/api/docs" if s.env != "prod" else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if s.env != "prod" else None,
        description="Backend for REGAIN. Errors share one format (ErrorBody); `message_key` is an i18n key.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    )
    errors.install(app)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex
        rid = rid[:64]
        request.state.request_id = rid
        structlog.contextvars.bind_contextvars(request_id=rid, path=request.url.path)
        try:
            if request.method in UNSAFE:
                length = request.headers.get("content-length")
                if length and length.isdigit() and int(length) > s.max_body_bytes:
                    response = error_response(request, 413, ErrorCode.payload_too_large)
                elif not _origin_ok(request, s.cors_origins):
                    response = error_response(request, 403, ErrorCode.csrf_origin)
                else:
                    response = await call_next(request)
            else:
                response = await call_next(request)
        except Exception:
            log.exception("request.unhandled")
            response = error_response(request, 500, ErrorCode.internal_error)
        response.headers["x-request-id"] = rid
        response.headers.setdefault("cache-control", "no-store")
        structlog.contextvars.clear_contextvars()
        return response

    for r in (
        system.router,
        auth.router,
        patients.router,
        catalog.router,
        training.router,
        care.router,
        admin.router,
        coach.router,
        progress.router,
        demo.router,
    ):
        app.include_router(r)
    return app


app = create_app()
