import uuid
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import db
from app.api import system
from app.config import get_settings
from app.logging import configure

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure(get_settings().log_level)
    db.engine()
    log.info("api.start", env=get_settings().env)
    yield
    await db.dispose()


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(
        title="REGAIN API",
        version=s.version,
        lifespan=lifespan,
        docs_url="/api/docs" if s.env != "prod" else None,
        openapi_url="/api/openapi.json",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    )

    @app.middleware("http")
    async def request_id(request: Request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex
        structlog.contextvars.bind_contextvars(request_id=rid, path=request.url.path)
        try:
            response = await call_next(request)
        except Exception:
            log.exception("request.unhandled")
            response = JSONResponse(
                status_code=500,
                content={"error": {"code": "internal_error", "message_key": "errors.internal"}},
            )
        response.headers["x-request-id"] = rid
        structlog.contextvars.clear_contextvars()
        return response

    app.include_router(system.router)
    return app


app = create_app()
