"""Password hashing (bcrypt) and JWT session helpers."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from b_end.db import DatabaseConfigError, get_connection, is_database_configured

_ALGORITHM = "HS256"
_TOKEN_TTL_DAYS = 7
DEFAULT_TARGET_ROLES = ["sde", "quant", "consult"]
_bearer = HTTPBearer(auto_error=False)


class AuthUser(BaseModel):
    id: str
    role: str
    email: str
    name: str
    rollNo: str
    isAdmin: bool
    branch: str = "Mechanical Engineering"
    year: str = "3rd year"
    cgpa: str = ""
    targetRoles: list[str] = Field(default_factory=lambda: list(DEFAULT_TARGET_ROLES))


def parse_roles(raw: Any) -> list[str]:
    import json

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


def student_to_user(row: dict) -> AuthUser:
    return AuthUser(
        id=str(row["id"]),
        role="student",
        email=row["email"],
        name=row["full_name"] or row["roll_no"],
        rollNo=row["roll_no"],
        isAdmin=False,
        branch=row.get("branch") or "Mechanical Engineering",
        year=row.get("year") or "3rd year",
        cgpa=row.get("cgpa") or "",
        targetRoles=parse_roles(row.get("target_roles")),
    )


def admin_user_from_row(row: dict | None = None) -> AuthUser:
    if row:
        return AuthUser(
            id="admin",
            role="admin",
            email=row.get("email") or "admin@iitm.ac.in",
            name=row.get("full_name") or "Admin",
            rollNo=row.get("roll_no") or "ADMIN",
            isAdmin=True,
            branch=row.get("branch") or "Mechanical Engineering",
            year=row.get("year") or "3rd year",
            cgpa=row.get("cgpa") or "",
            targetRoles=parse_roles(row.get("target_roles")),
        )
    return AuthUser(
        id="admin",
        role="admin",
        email="admin@iitm.ac.in",
        name="Admin",
        rollNo="ADMIN",
        isAdmin=True,
    )


def load_admin_user() -> AuthUser:
    if not is_database_configured():
        return admin_user_from_row()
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
        return admin_user_from_row(row)
    except Exception:
        return admin_user_from_row()


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthUser:
    if not creds or creds.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    claims = decode_access_token(creds.credentials)
    role = claims.get("role")

    if role == "admin" and claims.get("sub") == "admin":
        return load_admin_user()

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
        except DatabaseConfigError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Could not reach the PostgreSQL database. Check DATABASE_URL in b_end/.env.",
            ) from exc

        if not row:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account no longer exists. Please sign in again.",
            )
        return student_to_user(row)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid session.",
    )


def _jwt_secret() -> str:
    return os.getenv("JWT_SECRET", "dev-secret-change-me-in-production")


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt with a random salt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user: dict[str, Any]) -> str:
    """Create a signed JWT carrying the authenticated user's identity and role."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user["id"]),
        "role": user["role"],
        "email": user["email"],
        "name": user["name"],
        "rollNo": user["rollNo"],
        "isAdmin": bool(user["isAdmin"]),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=_TOKEN_TTL_DAYS)).timestamp()),
    }
    return jwt.encode(payload, _jwt_secret(), algorithm=_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT Bearer token."""
    try:
        return jwt.decode(token, _jwt_secret(), algorithms=[_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc
