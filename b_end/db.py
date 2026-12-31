"""Neon PostgreSQL connection and schema initialization."""

from __future__ import annotations

import os
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

_BASE_DIR = Path(__file__).resolve().parent
_ROOT_DIR = _BASE_DIR.parent

for _env_file in (_BASE_DIR / ".env", _ROOT_DIR / ".env.local", _ROOT_DIR / ".env"):
    if _env_file.exists():
        load_dotenv(_env_file, override=False)

_PLACEHOLDER_MARKERS = (
    "USER:PASSWORD@",
    "ep-your-neon-host",
    "<user>",
    "<password>",
)

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS students (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         TEXT NOT NULL UNIQUE,
    roll_no       TEXT NOT NULL UNIQUE,
    full_name     TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
"""

_schema_ready = False


class DatabaseConfigError(RuntimeError):
    """Raised when DATABASE_URL is missing or still set to the template placeholder."""


def get_database_url() -> str:
    """Return a validated PostgreSQL connection string from DATABASE_URL."""
    raw = (os.getenv("DATABASE_URL") or "").strip()
    if not raw or any(marker in raw for marker in _PLACEHOLDER_MARKERS):
        raise DatabaseConfigError(
            "DATABASE_URL is not configured. Set your Neon PostgreSQL connection string in b_end/.env."
        )
    parsed = urlparse(raw)
    if parsed.password and set(parsed.password) == {"*"}:
        raise DatabaseConfigError(
            "DATABASE_URL contains a masked password (********). In Neon Console -> Connect, reveal/show the password (or reset it) before copying the connection string into b_end/.env."
        )
    return _ensure_sslmode(raw)


def _ensure_sslmode(url: str) -> str:
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host in {"localhost", "127.0.0.1", "::1"}:
        return url
    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    if "sslmode" not in query:
        query["sslmode"] = "require"
        return urlunparse(parsed._replace(query=urlencode(query)))
    return url


def is_database_configured() -> bool:
    try:
        get_database_url()
        return True
    except DatabaseConfigError:
        return False


def init_db() -> None:
    """Create the students table if it does not already exist."""
    global _schema_ready
    url = get_database_url()
    with psycopg.connect(url, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(_SCHEMA_SQL)
    _schema_ready = True


@contextmanager
def get_connection() -> Iterator[psycopg.Connection[dict]]:
    """Open a PostgreSQL connection using DATABASE_URL, initializing schema if needed."""
    global _schema_ready
    if not _schema_ready:
        init_db()
    url = get_database_url()
    with psycopg.connect(url, row_factory=dict_row) as conn:
        yield conn
