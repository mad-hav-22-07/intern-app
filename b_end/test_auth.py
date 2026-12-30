"""Tests for FastAPI auth endpoints (student signup/login, admin login, /me)."""

from __future__ import annotations

import asyncio
import json
import os
import unittest
import uuid
from contextlib import contextmanager
from unittest.mock import patch

import psycopg

from b_end import main


class _FakeCursor:
    def __init__(self, rows: dict[str, dict]):
        self._rows = rows
        self._result: dict | None = None

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def execute(self, sql: str, params=()):
        normalized = " ".join(sql.split()).upper()
        if normalized.startswith("SELECT 1"):
            self._result = {"?column?": 1}
        elif normalized.startswith("INSERT INTO STUDENTS"):
            email, roll_no, full_name, pw_hash = params
            for existing in self._rows.values():
                if existing["email"] == email or existing["roll_no"] == roll_no:
                    raise psycopg.errors.UniqueViolation("duplicate key")
            row = {
                "id": str(uuid.uuid4()),
                "email": email,
                "roll_no": roll_no,
                "full_name": full_name,
                "password_hash": pw_hash,
            }
            self._rows[row["id"]] = row
            self._result = row
        elif "FROM STUDENTS WHERE EMAIL = %S" in normalized:
            (email,) = params
            self._result = next(
                (r for r in self._rows.values() if r["email"] == email),
                None,
            )
        elif "FROM STUDENTS WHERE ID = %S" in normalized:
            (student_id,) = params
            self._result = self._rows.get(student_id)
        else:
            raise AssertionError(f"Unexpected SQL: {sql}")

    def fetchone(self):
        return self._result


class _FakeConn:
    def __init__(self, rows: dict[str, dict]):
        self._rows = rows

    def cursor(self):
        return _FakeCursor(self._rows)

    def commit(self):
        pass


def _request(
    method: str,
    path: str,
    body: dict | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict]:
    raw_body = json.dumps(body).encode("utf-8") if body is not None else b""
    req_headers: list[tuple[bytes, bytes]] = []
    if body is not None:
        req_headers.append((b"content-type", b"application/json"))
        req_headers.append((b"content-length", str(len(raw_body)).encode("ascii")))
    for k, v in (headers or {}).items():
        req_headers.append((k.lower().encode("ascii"), v.encode("ascii")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": req_headers,
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8000),
    }

    sent_once = False
    status_code = 500
    chunks: list[bytes] = []

    async def receive():
        nonlocal sent_once
        if not sent_once:
            sent_once = True
            return {"type": "http.request", "body": raw_body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    asyncio.run(main.app(scope, receive, send))
    payload = json.loads(b"".join(chunks).decode("utf-8")) if chunks else {}
    return status_code, payload


class AuthApiTests(unittest.TestCase):
    def setUp(self):
        self.rows: dict[str, dict] = {}

    @contextmanager
    def _fake_get_connection(self):
        yield _FakeConn(self.rows)

    def test_health_reports_unconfigured_by_default(self):
        with patch.dict(os.environ, {"DATABASE_URL": ""}, clear=False):
            status_code, data = _request("GET", "/api/health")
            self.assertEqual(status_code, 200)
            self.assertEqual(data["status"], "ok")
            self.assertFalse(data["db_configured"])
            self.assertFalse(data["db_connected"])

    def test_admin_login_and_me(self):
        status_code, _ = _request(
            "POST",
            "/api/auth/admin/login",
            body={"username": "admin", "password": "wrong"},
        )
        self.assertEqual(status_code, 401)

        status_code, body = _request(
            "POST",
            "/api/auth/admin/login",
            body={"username": "admin", "password": "admin123"},
        )
        self.assertEqual(status_code, 200)
        self.assertTrue(body["user"]["isAdmin"])
        self.assertEqual(body["user"]["role"], "admin")

        me_status, me = _request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {body['token']}"},
        )
        self.assertEqual(me_status, 200)
        self.assertTrue(me["isAdmin"])

    def test_student_signup_rejects_non_smail_and_weak_password(self):
        status_code, body = _request(
            "POST",
            "/api/auth/student/signup",
            body={
                "name": "Test Student",
                "email": "student@gmail.com",
                "password": "StrongValue99",
            },
        )
        self.assertEqual(status_code, 400)
        self.assertIn("smail.iitm.ac.in", body["detail"])

        weak_status, _ = _request(
            "POST",
            "/api/auth/student/signup",
            body={
                "name": "Test Student",
                "email": "me23b042@smail.iitm.ac.in",
                "password": "short",
            },
        )
        self.assertEqual(weak_status, 400)

    def test_student_signup_login_and_me_flow(self):
        with patch.object(main, "get_connection", self._fake_get_connection):
            status_code, data = _request(
                "POST",
                "/api/auth/student/signup",
                body={
                    "name": "Aarav Sharma",
                    "email": "ME23B042@smail.iitm.ac.in",
                    "password": "CampusPrep2026!",
                },
            )
            self.assertEqual(status_code, 201)
            self.assertEqual(data["user"]["email"], "me23b042@smail.iitm.ac.in")
            self.assertEqual(data["user"]["rollNo"], "ME23B042")
            self.assertEqual(data["user"]["role"], "student")
            self.assertFalse(data["user"]["isAdmin"])

            # Stored password must be a bcrypt hash, never plaintext.
            stored = next(iter(self.rows.values()))
            self.assertNotEqual(stored["password_hash"], "CampusPrep2026!")
            self.assertTrue(stored["password_hash"].startswith("$2"))

            # Duplicate signup is rejected.
            dup_status, _ = _request(
                "POST",
                "/api/auth/student/signup",
                body={
                    "name": "Another Person",
                    "email": "me23b042@smail.iitm.ac.in",
                    "password": "CampusPrep2026!",
                },
            )
            self.assertEqual(dup_status, 409)

            # Wrong password fails.
            bad_status, _ = _request(
                "POST",
                "/api/auth/student/login",
                body={
                    "email": "me23b042@smail.iitm.ac.in",
                    "password": "WrongPassword99",
                },
            )
            self.assertEqual(bad_status, 401)

            # Correct password succeeds and /me returns the student.
            login_status, login = _request(
                "POST",
                "/api/auth/student/login",
                body={
                    "email": "me23b042@smail.iitm.ac.in",
                    "password": "CampusPrep2026!",
                },
            )
            self.assertEqual(login_status, 200)
            token = login["token"]

            me_status, me = _request(
                "GET",
                "/api/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            self.assertEqual(me_status, 200)
            self.assertEqual(me["rollNo"], "ME23B042")
            self.assertFalse(me["isAdmin"])

    def test_missing_database_url_returns_503_on_student_login(self):
        with patch.dict(os.environ, {"DATABASE_URL": ""}, clear=False):
            from b_end import db

            db._schema_ready = False
            status_code, body = _request(
                "POST",
                "/api/auth/student/login",
                body={
                    "email": "me23b042@smail.iitm.ac.in",
                    "password": "CampusPrep2026!",
                },
            )
            self.assertEqual(status_code, 503)
            self.assertIn("DATABASE_URL", body["detail"])


if __name__ == "__main__":
    unittest.main()
