# syntax=docker/dockerfile:1.7
FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_LINK_MODE=copy UV_COMPILE_BYTECODE=1
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
WORKDIR /app
# Exact, locked versions (regenerate with: uv pip compile pyproject.toml --extra dev --python-version 3.12 \
#   --python-platform linux -o requirements.lock). Unpinned installs broke the API once (opentelemetry-api 1.46).
COPY pyproject.toml requirements.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv pip install --system -r requirements.lock
COPY . .
RUN useradd --uid 10001 --create-home regain && chown -R regain /app
USER regain
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status==200 else 1)"
CMD ["sh", "-c", "alembic upgrade head && python -m app.seed && uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips='*'"]
