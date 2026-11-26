# backend/app/core/config.py
import logging
import secrets
from typing import List, Optional

from pydantic import ValidationInfo, field_validator
from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)

_PLACEHOLDER_SECRETS = {"", "your_secret_key_here", "default-dev-secret-key-change-in-production"}


class Settings(BaseSettings):
    app_name: str = "Brand Intelligence Platform"
    version: str = "1.0.0"
    # Secure by default: debug must be explicitly enabled (DEBUG=true in .env)
    debug: bool = False
    # Log every SQL statement (may include user data) - keep off unless debugging
    sql_echo: bool = False

    # JWT signing key. Required when DEBUG=false; in debug a random per-process key is used.
    secret_key: str = ""
    access_token_expire_minutes: int = 30
    # Browser sessions (httpOnly cookie set by POST /auth/session)
    session_expire_minutes: int = 480
    # Send the session cookie over HTTPS only. Defaults to on unless DEBUG=true.
    session_cookie_secure: Optional[bool] = None
    database_url: str = "sqlite+aiosqlite:///./brand_intelligence.db"

    # Service-to-service API key (header: X-API-Key). Grants the "admin" role. Optional.
    api_key: str = ""
    # Local development only: skip authentication entirely. Ignored unless DEBUG=true.
    auth_disabled: bool = False

    # First admin account, created by init_db when no users exist
    admin_email: str = ""
    admin_password: str = ""

    # Comma-separated list of allowed CORS origins ("*" is ignored)
    cors_origins: str = "http://localhost:3000"

    # Rate limiting (requests per minute per client IP, per process)
    rate_limit_enabled: bool = True
    rate_limit_default_per_minute: int = 120
    rate_limit_login_per_minute: int = 10

    # AI visibility monitor
    # Optional: without it the Anthropic SDK falls back to the ANTHROPIC_API_KEY env var / `ant` profile
    anthropic_api_key: str = ""
    visibility_model: str = "claude-opus-5-5"         # the assistant whose answers we monitor
    visibility_judge_model: str = "claude-opus-5-5"   # analyses the answers (claude-haiku-5-5 is far cheaper)
    visibility_web_search: bool = True                # mimic assistants that browse the web
    visibility_max_prompts: int = 50                  # per brand - every prompt costs credits per run
    visibility_concurrency: int = 4

    @field_validator("secret_key")
    @classmethod
    def _ensure_secret_key(cls, v: str, info: ValidationInfo) -> str:
        if v in _PLACEHOLDER_SECRETS:
            if not info.data.get("debug", False):
                raise ValueError("SECRET_KEY must be set when DEBUG=false")
            logger.warning("SECRET_KEY not set - using a random ephemeral key (debug only).")
            return secrets.token_urlsafe(48)
        if len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        return v

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip() and o.strip() != "*"]

    @property
    def auth_bypass(self) -> bool:
        return self.debug and self.auth_disabled

    @property
    def cookie_secure(self) -> bool:
        return (not self.debug) if self.session_cookie_secure is None else self.session_cookie_secure

    class Config:
        env_file = ".env"
        env_file_encoding = 'utf-8'
        # Older .env files still carry settings of removed features (REDIS_URL, NEWS_API_KEY, ...)
        extra = 'ignore'


settings = Settings()

if settings.auth_disabled and not settings.debug:
    logger.warning("AUTH_DISABLED is ignored because DEBUG=false.")
