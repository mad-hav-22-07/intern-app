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
    branch        TEXT NOT NULL DEFAULT 'Mechanical Engineering',
    year          TEXT NOT NULL DEFAULT '3rd year',
    cgpa          TEXT NOT NULL DEFAULT '',
    target_roles  JSONB NOT NULL DEFAULT '["sde","quant","consult"]'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE students ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT 'Mechanical Engineering';
ALTER TABLE students ADD COLUMN IF NOT EXISTS year TEXT NOT NULL DEFAULT '3rd year';
ALTER TABLE students ADD COLUMN IF NOT EXISTS cgpa TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS target_roles JSONB NOT NULL DEFAULT '["sde","quant","consult"]'::jsonb;

CREATE TABLE IF NOT EXISTS app_exam_submissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_key    TEXT NOT NULL,
    user_role   TEXT NOT NULL,
    exam_id     TEXT NOT NULL,
    exam_title  TEXT NOT NULL,
    exam_kind   TEXT NOT NULL CHECK (exam_kind IN ('mcq', 'coding')),
    role_id     TEXT NOT NULL DEFAULT '',
    difficulty  TEXT NOT NULL DEFAULT '',
    mode        TEXT NOT NULL DEFAULT 'solo',
    score       INTEGER NOT NULL,
    total       INTEGER NOT NULL,
    pct         INTEGER NOT NULL,
    duration_s  INTEGER NOT NULL DEFAULT 0,
    flags       INTEGER NOT NULL DEFAULT 0,
    details     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exam_submissions_user_created
    ON app_exam_submissions (user_key, created_at DESC);

CREATE TABLE IF NOT EXISTS app_profiles (
    user_key      TEXT PRIMARY KEY,
    email         TEXT NOT NULL DEFAULT 'admin@iitm.ac.in',
    roll_no       TEXT NOT NULL DEFAULT 'ADMIN',
    full_name     TEXT NOT NULL DEFAULT 'Admin',
    branch        TEXT NOT NULL DEFAULT 'Mechanical Engineering',
    year          TEXT NOT NULL DEFAULT '3rd year',
    cgpa          TEXT NOT NULL DEFAULT '',
    target_roles  JSONB NOT NULL DEFAULT '["sde","quant","consult"]'::jsonb,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forum_posts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title               TEXT NOT NULL,
    body                TEXT NOT NULL,
    topic               TEXT NOT NULL,
    flair               TEXT NOT NULL,
    author_name         TEXT NOT NULL,
    author_roll         TEXT NOT NULL,
    author_key          TEXT NOT NULL,
    is_anonymous        BOOLEAN NOT NULL DEFAULT FALSE,
    pinned              BOOLEAN NOT NULL DEFAULT FALSE,
    score               INTEGER NOT NULL DEFAULT 0,
    comment_count       INTEGER NOT NULL DEFAULT 0,
    report_count        INTEGER NOT NULL DEFAULT 0,
    accepted_comment_id UUID NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    edited_at           TIMESTAMPTZ NULL
);

ALTER TABLE forum_posts ALTER COLUMN score SET DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_forum_posts_topic_created
    ON forum_posts (topic, created_at DESC);

CREATE TABLE IF NOT EXISTS forum_comments (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id      UUID NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    parent_id    UUID NULL REFERENCES forum_comments(id) ON DELETE CASCADE,
    body         TEXT NOT NULL,
    author_name  TEXT NOT NULL,
    author_roll  TEXT NOT NULL,
    author_key   TEXT NOT NULL,
    is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
    score        INTEGER NOT NULL DEFAULT 1,
    deleted      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    edited_at    TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_forum_comments_post_created
    ON forum_comments (post_id, created_at ASC);

CREATE TABLE IF NOT EXISTS forum_votes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voter_key   TEXT NOT NULL,
    post_id     UUID NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    comment_id  UUID NULL REFERENCES forum_comments(id) ON DELETE CASCADE,
    value       SMALLINT NOT NULL CHECK (value IN (-1, 1)),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_forum_votes_post
    ON forum_votes (voter_key, post_id) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_forum_votes_comment
    ON forum_votes (voter_key, comment_id) WHERE comment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS forum_reports (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_key TEXT NOT NULL,
    post_id      UUID NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    comment_id   UUID NULL REFERENCES forum_comments(id) ON DELETE CASCADE,
    reason       TEXT NOT NULL DEFAULT 'other',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_forum_reports_post
    ON forum_reports (reporter_key, post_id) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_forum_reports_comment
    ON forum_reports (reporter_key, comment_id) WHERE comment_id IS NOT NULL;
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
    """Create and migrate application tables if they do not already exist."""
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
