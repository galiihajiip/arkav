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
    # Heavy or bulk endpoints, per signed-in user (Block 15 security review).
    rl_export_per_user: int = 10  # full JSON export per hour
    rl_csv_per_user: int = 60  # CSV downloads per hour
    rl_report_per_user: int = 20  # PDF report requests per hour
    rl_client_errors_per_ip: int = 30  # client error reports per minute (Block 16)
    rl_sync_per_user: int = (
        240  # sync / symptom uploads per minute (the outbox retries; bulk replays are batched)
    )

    max_body_bytes: int = 2 * 1024 * 1024
    db_pool_size: int = 10
    db_max_overflow: int = 20
    seed_demo: bool = False
    # Demo mode (Block 17): one-tap sign-in to synthetic accounts for the pitch. Never on for real users.
    demo_mode: bool = False
    inactivity_days: int = 3

    # M7 coach LLM (Block 13, ADR-0017). "off" (default): templates only. "anthropic": needs ANTHROPIC_API_KEY (or an
    # `ant auth login` profile) in the API's environment. "mock": deterministic, for tests and demos.
    llm_provider: str = "off"
    llm_model: str = "claude-opus-5-5"
    llm_effort: str = "low"
    llm_timeout_s: float = 20.0
    llm_daily_budget_usd: float = 2.0  # all users together; over it, templates answer until the next UTC day
    llm_user_per_hour: int = 20

    # Web Push (Block 14). Empty: the server generates a VAPID key pair once and keeps it in the database.
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_contact: str = (
        "mailto:admin@regain.example"  # LLM-worded replies per user per hour; more are answered by templates
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
