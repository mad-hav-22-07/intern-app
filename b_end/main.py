"""FastAPI backend for student (Neon PostgreSQL) and admin authentication."""

from __future__ import annotations

import logging
import os
import re
from contextlib import asynccontextmanager
from typing import Literal

import psycopg
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from b_end.db import DatabaseConfigError, get_connection, init_db, is_database_configured
from b_end.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

logger = logging.getLogger("intern_app.api")

INSTITUTE_DOMAIN = "smail.iitm.ac.in"
MIN_PASSWORD_LEN = 10
_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
_COMMON_PASSWORDS = (
    "password",
    "iitmadras",
    "iitm2026",
    "1234567890",
    "qwertyuiop",
    "admin12345",
    "letmein123",
)

ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin123"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        init_db()
        logger.info("Connected to PostgreSQL and verified students table.")
    except DatabaseConfigError as exc:
        logger.warning("%s", exc)
    except Exception as exc:  # pragma: no cover - startup connectivity diagnostic
        logger.warning("Could not initialize PostgreSQL on startup: %s", exc)
    yield


app = FastAPI(title="Internship Prep Drive API", lifespan=lifespan)

_cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_bearer = HTTPBearer(auto_error=False)


class StudentSignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class StudentLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class AdminLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1, max_length=256)


class AuthUserResponse(BaseModel):
    id: str
    role: Literal["student", "admin"]
    email: str
    name: str
    rollNo: str
    isAdmin: bool


class AuthResponse(BaseModel):
    token: str
    user: AuthUserResponse


def _normalize_institute_email(raw: str) -> str:
    email = raw.strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Enter your institute email.")
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="That is not a valid email address.")
    if not email.endswith(f"@{INSTITUTE_DOMAIN}"):
        raise HTTPException(
            status_code=400,
            detail=f"Accounts are limited to @{INSTITUTE_DOMAIN} addresses.",
        )
    return email


def _roll_from_email(email: str) -> str:
    return email.split("@", 1)[0].upper()


def _validate_password(password: str) -> None:
    if len(password) < MIN_PASSWORD_LEN:
        raise HTTPException(
            status_code=400,
            detail=f"Password must be at least {MIN_PASSWORD_LEN} characters.",
        )
    if not (re.search(r"[a-zA-Z]", password) and re.search(r"\d", password)):
        raise HTTPException(
            status_code=400,
            detail="Password must include at least one letter and one number.",
        )
    lowered = password.lower()
    if any(word in lowered for word in _COMMON_PASSWORDS):
        raise HTTPException(
            status_code=400,
            detail="That password is too easy to guess. Pick another.",
        )


def _student_to_user(row: dict) -> AuthUserResponse:
    return AuthUserResponse(
        id=str(row["id"]),
        role="student",
        email=row["email"],
        name=row["full_name"] or row["roll_no"],
        rollNo=row["roll_no"],
        isAdmin=False,
    )


def _admin_user() -> AuthUserResponse:
    return AuthUserResponse(
        id="admin",
        role="admin",
        email="admin@iitm.ac.in",
        name="Admin",
        rollNo="ADMIN",
        isAdmin=True,
    )


def _db_error_to_http(exc: Exception) -> HTTPException:
    if isinstance(exc, DatabaseConfigError):
        return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    logger.exception("PostgreSQL error")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Could not reach the PostgreSQL database. Check DATABASE_URL in b_end/.env.",
    )


@app.get("/api/health")
def health():
    configured = is_database_configured()
    connected = False
    error: str | None = None
    if configured:
        try:
            with get_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
            connected = True
        except Exception as exc:
            error = str(exc)
    return {
        "status": "ok",
        "db_configured": configured,
        "db_connected": connected,
        **({"error": error} if error else {}),
    }


@app.post("/api/auth/student/signup", response_model=AuthResponse, status_code=201)
def student_signup(body: StudentSignupRequest):
    name = body.name.strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Enter your full name.")
    email = _normalize_institute_email(body.email)
    _validate_password(body.password)

    roll_no = _roll_from_email(email)
    pw_hash = hash_password(body.password)

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO students (email, roll_no, full_name, password_hash)
                    VALUES (%s, %s, %s, %s)
                    RETURNING id, email, roll_no, full_name
                    """,
                    (email, roll_no, name, pw_hash),
                )
                row = cur.fetchone()
            conn.commit()
    except psycopg.errors.UniqueViolation as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account already exists for this email or roll number. Sign in instead.",
        ) from exc
    except Exception as exc:
        raise _db_error_to_http(exc) from exc

    user = _student_to_user(row)
    token = create_access_token(user.model_dump())
    return AuthResponse(token=token, user=user)


@app.post("/api/auth/student/login", response_model=AuthResponse)
def student_login(body: StudentLoginRequest):
    email = _normalize_institute_email(body.email)

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, email, roll_no, full_name, password_hash
                    FROM students
                    WHERE email = %s
                    """,
                    (email,),
                )
                row = cur.fetchone()
    except Exception as exc:
        raise _db_error_to_http(exc) from exc

    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="That email and password do not match.",
        )

    user = _student_to_user(row)
    token = create_access_token(user.model_dump())
    return AuthResponse(token=token, user=user)


@app.post("/api/auth/admin/login", response_model=AuthResponse)
def admin_login(body: AdminLoginRequest):
    username = body.username.strip()
    if username != ADMIN_USERNAME or body.password != ADMIN_PASSWORD:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin username or password.",
        )

    user = _admin_user()
    token = create_access_token(user.model_dump())
    return AuthResponse(token=token, user=user)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthUserResponse:
    if not creds or creds.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    claims = decode_access_token(creds.credentials)
    role = claims.get("role")

    if role == "admin" and claims.get("sub") == "admin":
        return _admin_user()

    if role == "student":
        student_id = claims.get("sub")
        try:
            with get_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, email, roll_no, full_name
                        FROM students
                        WHERE id = %s
                        """,
                        (student_id,),
                    )
                    row = cur.fetchone()
        except Exception as exc:
            raise _db_error_to_http(exc) from exc

        if not row:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account no longer exists. Please sign in again.",
            )
        return _student_to_user(row)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid session.",
    )


@app.get("/api/auth/me", response_model=AuthUserResponse)
def auth_me(user: AuthUserResponse = Depends(get_current_user)):
    return user
