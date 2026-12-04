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


@lru_cache
def get_settings() -> Settings:
    return Settings()
