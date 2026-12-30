"""Tests for FastAPI auth, profile persistence, and exam history endpoints."""

from __future__ import annotations

import asyncio
import json
import os
import unittest
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from unittest.mock import patch

import psycopg

from b_end import main, security


class _FakeCursor:
    def __init__(self, rows: dict[str, dict], exam_rows: list[dict], admin_rows: dict[str, dict]):
        self._rows = rows
        self._exam_rows = exam_rows
        self._admin_rows = admin_rows
        self._result: dict | None = None
        self._results: list[dict] = []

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
                "branch": "Mechanical Engineering",
                "year": "3rd year",
                "cgpa": "",
                "target_roles": ["sde", "quant", "consult"],
            }
            self._rows[row["id"]] = row
            self._result = row
        elif normalized.startswith("UPDATE STUDENTS SET"):
            full_name, roll_no, branch, year, cgpa, target_roles_json, student_id = params
            for other_id, existing in self._rows.items():
                if other_id != student_id and existing["roll_no"] == roll_no:
                    raise psycopg.errors.UniqueViolation("duplicate roll_no")
            row = self._rows.get(student_id)
            if row:
                row["full_name"] = full_name
                row["roll_no"] = roll_no
                row["branch"] = branch
                row["year"] = year
                row["cgpa"] = cgpa
                row["target_roles"] = json.loads(target_roles_json)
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
        elif normalized.startswith("INSERT INTO APP_EXAM_SUBMISSIONS"):
            (
                user_key,
                user_role,
                exam_id,
                exam_title,
                exam_kind,
                role_id,
                difficulty,
                mode,
                score,
                total,
                pct,
                duration_s,
                flags,
                details_json,
            ) = params
            row = {
                "id": str(uuid.uuid4()),
                "user_key": user_key,
                "user_role": user_role,
                "exam_id": exam_id,
                "exam_title": exam_title,
                "exam_kind": exam_kind,
                "role_id": role_id,
                "difficulty": difficulty,
                "mode": mode,
                "score": score,
                "total": total,
                "pct": pct,
                "duration_s": duration_s,
                "flags": flags,
                "details": json.loads(details_json),
                "created_at": datetime.now(timezone.utc),
            }
            self._exam_rows.insert(0, row)
            self._result = row
        elif "FROM APP_EXAM_SUBMISSIONS WHERE USER_KEY = %S" in normalized:
            (user_key,) = params
            self._results = [r for r in self._exam_rows if r["user_key"] == user_key]
        elif "FROM APP_PROFILES WHERE USER_KEY = 'ADMIN'" in normalized:
            self._result = self._admin_rows.get("admin")
        elif normalized.startswith("INSERT INTO APP_PROFILES"):
            email, roll_no, full_name, branch, year, cgpa, target_roles_json = params
            row = {
                "email": email,
                "roll_no": roll_no,
                "full_name": full_name,
                "branch": branch,
                "year": year,
                "cgpa": cgpa,
                "target_roles": json.loads(target_roles_json),
            }
            self._admin_rows["admin"] = row
            self._result = row
        else:
            raise AssertionError(f"Unexpected SQL: {sql}")

    def fetchone(self):
        return self._result

    def fetchall(self):
        return self._results


class _FakeConn:
    def __init__(self, rows: dict[str, dict], exam_rows: list[dict], admin_rows: dict[str, dict]):
        self._rows = rows
        self._exam_rows = exam_rows
        self._admin_rows = admin_rows

    def cursor(self):
        return _FakeCursor(self._rows, self._exam_rows, self._admin_rows)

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
        self.exam_rows: list[dict] = []
        self.admin_rows: dict[str, dict] = {}

    @contextmanager
    def _fake_get_connection(self):
        yield _FakeConn(self.rows, self.exam_rows, self.admin_rows)

    def _patch_db(self):
        return patch.multiple(
            main,
            get_connection=self._fake_get_connection,
        )

    def test_health_reports_unconfigured_by_default(self):
        with patch.dict(os.environ, {"DATABASE_URL": ""}, clear=False):
            status_code, data = _request("GET", "/api/health")
            self.assertEqual(status_code, 200)
            self.assertEqual(data["status"], "ok")
            self.assertFalse(data["db_configured"])
            self.assertFalse(data["db_connected"])

    def test_admin_login_and_me(self):
        with patch.object(main, "get_connection", self._fake_get_connection), patch.object(
            security, "get_connection", self._fake_get_connection
        ):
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

            auth_hdr = {"Authorization": f"Bearer {body['token']}"}
            me_status, me = _request("GET", "/api/auth/me", headers=auth_hdr)
            self.assertEqual(me_status, 200)
            self.assertTrue(me["isAdmin"])

            # Admin profile updates persist across /api/auth/me reloads.
            p_status, patched = _request(
                "PATCH",
                "/api/profile",
                headers=auth_hdr,
                body={"name": "Admin Joel", "year": "1st year", "cgpa": "9.0"},
            )
            self.assertEqual(p_status, 200)
            self.assertEqual(patched["year"], "1st year")

            me2_status, me2 = _request("GET", "/api/auth/me", headers=auth_hdr)
            self.assertEqual(me2_status, 200)
            self.assertEqual(me2["name"], "Admin Joel")
            self.assertEqual(me2["year"], "1st year")
            self.assertEqual(me2["cgpa"], "9.0")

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

    def test_student_signup_login_profile_and_exam_history_flow(self):
        with patch.object(main, "get_connection", self._fake_get_connection), patch.object(
            security, "get_connection", self._fake_get_connection
        ):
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
            auth_hdr = {"Authorization": f"Bearer {token}"}

            me_status, me = _request("GET", "/api/auth/me", headers=auth_hdr)
            self.assertEqual(me_status, 200)
            self.assertEqual(me["rollNo"], "ME23B042")
            self.assertFalse(me["isAdmin"])

            # Update profile via PATCH /api/profile and verify /me persists changes.
            patch_status, updated = _request(
                "PATCH",
                "/api/profile",
                headers=auth_hdr,
                body={
                    "name": "Aarav S.",
                    "rollNo": "ME23B042",
                    "branch": "Computer Science & Engineering",
                    "year": "4th year",
                    "cgpa": "9.12",
                    "targetRoles": ["sde", "aiml"],
                },
            )
            self.assertEqual(patch_status, 200)
            self.assertEqual(updated["name"], "Aarav S.")
            self.assertEqual(updated["branch"], "Computer Science & Engineering")
            self.assertEqual(updated["year"], "4th year")
            self.assertEqual(updated["cgpa"], "9.12")
            self.assertEqual(updated["targetRoles"], ["sde", "aiml"])

            # Submit MCQ and coding exam scorecards, then read /api/exams/history.
            mcq_status, mcq = _request(
                "POST",
                "/api/exams/submit",
                headers=auth_hdr,
                body={
                    "examId": "ex-sde-1",
                    "examTitle": "SDE Screening Mock",
                    "examKind": "mcq",
                    "roleId": "sde",
                    "difficulty": "Medium",
                    "mode": "solo",
                    "score": 4,
                    "total": 5,
                    "pct": 80,
                    "durationSeconds": 420,
                    "flags": 0,
                },
            )
            self.assertEqual(mcq_status, 201)
            self.assertEqual(mcq["pct"], 80)

            coding_status, coding = _request(
                "POST",
                "/api/exams/submit",
                headers=auth_hdr,
                body={
                    "examId": "cr-quant-1",
                    "examTitle": "Quant Coding OA",
                    "examKind": "coding",
                    "roleId": "quant",
                    "difficulty": "Hard",
                    "mode": "solo",
                    "score": 12,
                    "total": 15,
                    "pct": 80,
                    "durationSeconds": 1800,
                    "flags": 1,
                    "details": {"solvedCount": 1, "problemCount": 2},
                },
            )
            self.assertEqual(coding_status, 201)
            self.assertEqual(coding["flags"], 1)

            hist_status, hist = _request("GET", "/api/exams/history", headers=auth_hdr)
            self.assertEqual(hist_status, 200)
            self.assertEqual(len(hist["items"]), 2)
            self.assertEqual(hist["items"][0]["examId"], "cr-quant-1")
            self.assertEqual(hist["items"][1]["examId"], "ex-sde-1")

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
