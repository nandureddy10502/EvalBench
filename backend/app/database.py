from collections.abc import AsyncGenerator
import ssl
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import settings


def build_async_database_url(raw_url: str) -> tuple[str, dict[str, Any]]:
    """Normalize PostgreSQL URLs (including Neon SSL query params) for SQLAlchemy + asyncpg."""
    if not raw_url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env or environment variables."
        )

    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parsed = urlparse(url)
    query_params = parse_qs(parsed.query, keep_blank_values=True)

    connect_args: dict[str, Any] = {}
    sslmode_values = query_params.pop("sslmode", None)
    # asyncpg rejects psycopg-style channel_binding query parameter
    query_params.pop("channel_binding", None)

    if sslmode_values:
        sslmode = sslmode_values[0].lower()
        if sslmode in {"require", "verify-ca", "verify-full"}:
            connect_args["ssl"] = ssl.create_default_context()
        elif sslmode == "disable":
            connect_args["ssl"] = False
    elif "neon.tech" in (parsed.hostname or ""):
        connect_args["ssl"] = ssl.create_default_context()

    cleaned_query = urlencode(query_params, doseq=True)
    cleaned_url = urlunparse(parsed._replace(query=cleaned_query))
    return cleaned_url, connect_args


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy ORM models."""


_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def get_engine() -> AsyncEngine:
    """Return a lazily initialized async SQLAlchemy engine."""
    global _engine
    if _engine is None:
        db_url, connect_args = build_async_database_url(settings.DATABASE_URL)
        _engine = create_async_engine(
            db_url,
            connect_args=connect_args,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=5,
            pool_recycle=300,
        )
    return _engine


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    """Return a lazily initialized async session factory."""
    global _session_factory
    if _session_factory is None:
        _session_factory = async_sessionmaker(
            bind=get_engine(),
            class_=AsyncSession,
            expire_on_commit=False,
        )
    return _session_factory


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async database session."""
    session_factory = get_session_factory()
    async with session_factory() as session:
        yield session
