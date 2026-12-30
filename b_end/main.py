"""FastAPI backend for student/admin auth, persistent profiles, and exam history."""

from __future__ import annotations

import json
import logging
import os
import re
from contextlib import asynccontextmanager
from typing import Any, Literal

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
DEFAULT_TARGET_ROLES = ["sde", "quant", "consult"]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        init_db()
        logger.info("Connected to PostgreSQL and verified schema.")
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


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    rollNo: str | None = Field(default=None, max_length=40)
    branch: str | None = Field(default=None, max_length=120)
    year: str | None = Field(default=None, max_length=40)
    cgpa: str | None = Field(default=None, max_length=20)
    targetRoles: list[str] | None = None


class ExamSubmitRequest(BaseModel):
    examId: str = Field(min_length=1, max_length=120)
    examTitle: str = Field(min_length=1, max_length=200)
    examKind: Literal["mcq", "coding"]
    roleId: str = Field(default="", max_length=40)
    difficulty: str = Field(default="", max_length=40)
    mode: Literal["solo", "vs"] = "solo"
    score: int = Field(ge=0)
    total: int = Field(ge=1)
    pct: int = Field(ge=0, le=100)
    durationSeconds: int = Field(default=0, ge=0)
    flags: int = Field(default=0, ge=0)
    details: dict[str, Any] = Field(default_factory=dict)


class AuthUserResponse(BaseModel):
    id: str
    role: Literal["student", "admin"]
    email: str
    name: str
    rollNo: str
    isAdmin: bool
    branch: str = "Mechanical Engineering"
    year: str = "3rd year"
    cgpa: str = ""
    targetRoles: list[str] = Field(default_factory=lambda: list(DEFAULT_TARGET_ROLES))


class AuthResponse(BaseModel):
    token: str
    user: AuthUserResponse


class ExamSubmissionResponse(BaseModel):
    id: str
    examId: str
    examTitle: str
    examKind: Literal["mcq", "coding"]
    roleId: str
    difficulty: str
    mode: str
    score: int
    total: int
    pct: int
    durationSeconds: int
    flags: int
    details: dict[str, Any]
    createdAt: str


class ExamHistoryResponse(BaseModel):
    items: list[ExamSubmissionResponse]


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


def _parse_roles(raw: Any) -> list[str]:
    if isinstance(raw, list):
        return [str(x) for x in raw]
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return [str(x) for x in parsed]
        except ValueError:
            pass
    return list(DEFAULT_TARGET_ROLES)


def _student_to_user(row: dict) -> AuthUserResponse:
    return AuthUserResponse(
        id=str(row["id"]),
        role="student",
        email=row["email"],
        name=row["full_name"] or row["roll_no"],
        rollNo=row["roll_no"],
        isAdmin=False,
        branch=row.get("branch") or "Mechanical Engineering",
        year=row.get("year") or "3rd year",
        cgpa=row.get("cgpa") or "",
        targetRoles=_parse_roles(row.get("target_roles")),
    )


def _admin_user(row: dict | None = None) -> AuthUserResponse:
    if row:
        return AuthUserResponse(
            id="admin",
            role="admin",
            email=row.get("email") or "admin@iitm.ac.in",
            name=row.get("full_name") or "Admin",
            rollNo=row.get("roll_no") or "ADMIN",
            isAdmin=True,
            branch=row.get("branch") or "Mechanical Engineering",
            year=row.get("year") or "3rd year",
            cgpa=row.get("cgpa") or "",
            targetRoles=_parse_roles(row.get("target_roles")),
        )
    return AuthUserResponse(
        id="admin",
        role="admin",
        email="admin@iitm.ac.in",
        name="Admin",
        rollNo="ADMIN",
        isAdmin=True,
    )


def _load_admin_user() -> AuthUserResponse:
    if not is_database_configured():
        return _admin_user()
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT email, roll_no, full_name, branch, year, cgpa, target_roles
                    FROM app_profiles
                    WHERE user_key = 'admin'
                    """,
                )
                row = cur.fetchone()
        return _admin_user(row)
    except Exception:
        return _admin_user()


def _row_to_exam_submission(row: dict) -> ExamSubmissionResponse:
    created = row["created_at"]
    created_iso = created.isoformat() if hasattr(created, "isoformat") else str(created)
    details = row.get("details")
    if isinstance(details, str):
        try:
            details = json.loads(details)
        except ValueError:
            details = {}
    if not isinstance(details, dict):
        details = {}

    return ExamSubmissionResponse(
        id=str(row["id"]),
        examId=row["exam_id"],
        examTitle=row["exam_title"],
        examKind=row["exam_kind"],
        roleId=row.get("role_id") or "",
        difficulty=row.get("difficulty") or "",
        mode=row.get("mode") or "solo",
        score=int(row["score"]),
        total=int(row["total"]),
        pct=int(row["pct"]),
        durationSeconds=int(row.get("duration_s") or 0),
        flags=int(row.get("flags") or 0),
        details=details,
        createdAt=created_iso,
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
                    RETURNING id, email, roll_no, full_name, branch, year, cgpa, target_roles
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
                    SELECT id, email, roll_no, full_name, password_hash, branch, year, cgpa, target_roles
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

    user = _load_admin_user()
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
        return _load_admin_user()

    if role == "student":
        student_id = claims.get("sub")
        try:
            with get_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, email, roll_no, full_name, branch, year, cgpa, target_roles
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


@app.patch("/api/profile", response_model=AuthUserResponse)
def update_profile(
    body: ProfileUpdateRequest,
    user: AuthUserResponse = Depends(get_current_user),
):
    next_name = body.name.strip() if body.name is not None else user.name
    if len(next_name) < 2:
        raise HTTPException(status_code=400, detail="Enter your full name.")

    next_roll = body.rollNo.strip().upper() if body.rollNo is not None else user.rollNo
    if not next_roll:
        raise HTTPException(status_code=400, detail="Enter your roll number.")

    next_branch = body.branch.strip() if body.branch is not None else user.branch
    next_year = body.year.strip() if body.year is not None else user.year
    next_cgpa = body.cgpa.strip() if body.cgpa is not None else user.cgpa
    next_roles = body.targetRoles if body.targetRoles is not None else user.targetRoles

    if user.role == "admin":
        try:
            with get_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO app_profiles (
                            user_key, email, roll_no, full_name, branch, year, cgpa, target_roles, updated_at
                        )
                        VALUES ('admin', %s, %s, %s, %s, %s, %s, %s::jsonb, NOW())
                        ON CONFLICT (user_key) DO UPDATE SET
                            roll_no = EXCLUDED.roll_no,
                            full_name = EXCLUDED.full_name,
                            branch = EXCLUDED.branch,
                            year = EXCLUDED.year,
                            cgpa = EXCLUDED.cgpa,
                            target_roles = EXCLUDED.target_roles,
                            updated_at = NOW()
                        RETURNING email, roll_no, full_name, branch, year, cgpa, target_roles
                        """,
                        (
                            user.email,
                            next_roll,
                            next_name,
                            next_branch,
                            next_year,
                            next_cgpa,
                            json.dumps(next_roles),
                        ),
                    )
                    row = cur.fetchone()
                conn.commit()
            return _admin_user(row)
        except Exception as exc:
            raise _db_error_to_http(exc) from exc

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE students
                    SET full_name = %s,
                        roll_no = %s,
                        branch = %s,
                        year = %s,
                        cgpa = %s,
                        target_roles = %s::jsonb,
                        updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, email, roll_no, full_name, branch, year, cgpa, target_roles
                    """,
                    (
                        next_name,
                        next_roll,
                        next_branch,
                        next_year,
                        next_cgpa,
                        json.dumps(next_roles),
                        user.id,
                    ),
                )
                row = cur.fetchone()
            conn.commit()
    except psycopg.errors.UniqueViolation as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That roll number is already linked to another account.",
        ) from exc
    except Exception as exc:
        raise _db_error_to_http(exc) from exc

    if not row:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    return _student_to_user(row)


@app.post("/api/exams/submit", response_model=ExamSubmissionResponse, status_code=201)
def submit_exam(
    body: ExamSubmitRequest,
    user: AuthUserResponse = Depends(get_current_user),
):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO app_exam_submissions (
                        user_key, user_role, exam_id, exam_title, exam_kind,
                        role_id, difficulty, mode, score, total, pct,
                        duration_s, flags, details
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                    RETURNING id, exam_id, exam_title, exam_kind, role_id, difficulty,
                              mode, score, total, pct, duration_s, flags, details, created_at
                    """,
                    (
                        user.id,
                        user.role,
                        body.examId,
                        body.examTitle,
                        body.examKind,
                        body.roleId,
                        body.difficulty,
                        body.mode,
                        body.score,
                        body.total,
                        body.pct,
                        body.durationSeconds,
                        body.flags,
                        json.dumps(body.details),
                    ),
                )
                row = cur.fetchone()
            conn.commit()
    except Exception as exc:
        raise _db_error_to_http(exc) from exc

    return _row_to_exam_submission(row)


@app.get("/api/exams/history", response_model=ExamHistoryResponse)
def list_exam_history(user: AuthUserResponse = Depends(get_current_user)):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, exam_id, exam_title, exam_kind, role_id, difficulty,
                           mode, score, total, pct, duration_s, flags, details, created_at
                    FROM app_exam_submissions
                    WHERE user_key = %s
                    ORDER BY created_at DESC
                    LIMIT 50
                    """,
                    (user.id,),
                )
                rows = cur.fetchall()
    except Exception as exc:
        raise _db_error_to_http(exc) from exc

    return ExamHistoryResponse(items=[_row_to_exam_submission(r) for r in rows])
