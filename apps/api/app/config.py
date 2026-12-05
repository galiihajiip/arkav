from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables (see repo-root .env.example)."""

    model_config = SettingsConfigDict(env_prefix="REGAIN_", env_file=None, extra="ignore")

    env: str = "dev"
    database_url: str = "postgresql+asyncpg://regain:regain@db:5432/regain"
    redis_url: str = "redis://redis:6379/0"
    cors_origins: list[str] = ["https://localhost"]
    log_level: str = "INFO"
    version: str = "0.1.0"

    # Auth (ADR-0008). Long sliding sessions: elderly users should rarely have to log in again on their own device.
    session_cookie: str = "regain_session"
    session_ttl_days: int = 30
    cookie_secure: bool = True
    # argon2id cost. Defaults follow the argon2-cffi/RFC 9106 "low memory" profile; tests lower them for speed.
    argon2_time_cost: int = 3
    argon2_memory_kib: int = 65536
    argon2_parallelism: int = 4

    # Rate limits (per window, Redis fixed window).
    rl_login_per_ip: int = 30  # per minute
    rl_login_fail_per_account: int = 10  # failed attempts per 15 minutes
    rl_register_per_ip: int = 20  # per hour
    rl_invite_accept_per_user: int = 10  # per 15 minutes

    max_body_bytes: int = 2 * 1024 * 1024
    db_pool_size: int = 10
    db_max_overflow: int = 20
    seed_demo: bool = False
    inactivity_days: int = 3


@lru_cache
def get_settings() -> Settings:
    return Settings()
