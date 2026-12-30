"""Tests for forum moderation and /api/forum/* endpoints."""

from __future__ import annotations

import asyncio
import json
import os
import unittest
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from unittest.mock import patch

from b_end import forum_routes, main, moderation


class _FakeForumCursor:
    def __init__(self, state: dict):
        self.state = state
        self._one: dict | None = None
        self._many: list[dict] = []

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def execute(self, sql: str, params=()):
        norm = " ".join(sql.split()).upper()
        posts: dict[str, dict] = self.state["posts"]
        comments: dict[str, dict] = self.state["comments"]
        votes: list[dict] = self.state["votes"]
        reports: list[dict] = self.state["reports"]

        if norm.startswith("INSERT INTO FORUM_POSTS"):
            title, body, topic, flair, author_name, author_roll, author_key, is_anon = params
            pid = str(uuid.uuid4())
            row = {
                "id": pid,
                "title": title,
                "body": body,
                "topic": topic,
                "flair": flair,
                "author_name": author_name,
                "author_roll": author_roll,
                "author_key": author_key,
                "is_anonymous": is_anon,
                "pinned": False,
                "score": 0,
                "comment_count": 0,
                "report_count": 0,
                "accepted_comment_id": None,
                "created_at": datetime.now(timezone.utc),
                "edited_at": None,
            }
            posts[pid] = row
            self._one = row
        elif "FROM FORUM_POSTS" in norm and "WHERE ID = %S" in norm and norm.startswith("SELECT ID, TITLE"):
            (pid,) = params
            self._one = posts.get(pid)
        elif norm.startswith("SELECT ID, TITLE, BODY, TOPIC"):
            self._many = list(posts.values())
        elif norm.startswith("SELECT TOPIC, COUNT(*)::INT"):
            counts: dict[str, int] = {}
            for p in posts.values():
                counts[p["topic"]] = counts.get(p["topic"], 0) + 1
            self._many = [{"topic": k, "cnt": v} for k, v in counts.items()]
        elif norm.startswith("SELECT ID FROM FORUM_POSTS WHERE ID = %S"):
            (pid,) = params
            self._one = {"id": pid} if pid in posts else None
        elif norm.startswith("SELECT AUTHOR_KEY FROM FORUM_POSTS WHERE ID = %S"):
            (pid,) = params
            p = posts.get(pid)
            self._one = {"author_key": p["author_key"]} if p else None
        elif norm.startswith("INSERT INTO FORUM_COMMENTS"):
            pid, parent_id, body, author_name, author_roll, author_key, is_anon = params
            cid = str(uuid.uuid4())
            row = {
                "id": cid,
                "post_id": pid,
                "parent_id": parent_id,
                "body": body,
                "author_name": author_name,
                "author_roll": author_roll,
                "author_key": author_key,
                "is_anonymous": is_anon,
                "score": 1,
                "deleted": False,
                "created_at": datetime.now(timezone.utc),
                "edited_at": None,
            }
            comments[cid] = row
            self._one = row
        elif norm.startswith("UPDATE FORUM_POSTS SET COMMENT_COUNT = COMMENT_COUNT + 1"):
            (pid,) = params
            if pid in posts:
                posts[pid]["comment_count"] += 1
        elif norm.startswith("SELECT ID, POST_ID, PARENT_ID"):
            (pid,) = params
            self._many = [c for c in comments.values() if c["post_id"] == pid]
        elif norm.startswith("SELECT ID, VALUE FROM FORUM_VOTES"):
            voter_key, target_id = params
            self._one = next(
                (v for v in votes if v["voter_key"] == voter_key and (v["post_id"] == target_id or v["comment_id"] == target_id)),
                None,
            )
        elif norm.startswith("INSERT INTO FORUM_VOTES"):
            voter_key, target_id, val = params
            vid = str(uuid.uuid4())
            is_post = "POST_ID" in norm
            votes.append({
                "id": vid,
                "voter_key": voter_key,
                "post_id": target_id if is_post else None,
                "comment_id": None if is_post else target_id,
                "value": val,
            })
        elif norm.startswith("DELETE FROM FORUM_VOTES"):
            (vid,) = params
            votes[:] = [v for v in votes if v["id"] != vid]
        elif norm.startswith("UPDATE FORUM_POSTS SET SCORE = SCORE + %S"):
            delta, pid = params
            p = posts.get(pid)
            if p:
                p["score"] += delta
                self._one = {"score": p["score"]}
            else:
                self._one = None
        elif norm.startswith("INSERT INTO FORUM_REPORTS"):
            reporter_key, target_id, reason = params
            is_post = "POST_ID" in norm
            dup = any(
                r["reporter_key"] == reporter_key and (r["post_id"] == target_id if is_post else r["comment_id"] == target_id)
                for r in reports
            )
            if dup:
                self._one = None
            else:
                rid = str(uuid.uuid4())
                reports.append({
                    "id": rid,
                    "reporter_key": reporter_key,
                    "post_id": target_id if is_post else None,
                    "comment_id": None if is_post else target_id,
                    "reason": reason,
                })
                self._one = {"id": rid}
        elif norm.startswith("UPDATE FORUM_POSTS SET REPORT_COUNT"):
            (pid,) = params
            if pid in posts:
                posts[pid]["report_count"] += 1
        elif norm.startswith("SELECT SCORE FROM FORUM_POSTS WHERE AUTHOR_KEY = %S"):
            (uid,) = params
            self._many = [{"score": p["score"]} for p in posts.values() if p["author_key"] == uid]
        elif norm.startswith("SELECT SCORE FROM FORUM_COMMENTS WHERE AUTHOR_KEY = %S"):
            (uid,) = params
            self._many = [
                {"score": c["score"]}
                for c in comments.values()
                if c["author_key"] == uid and not c["deleted"]
            ]
        else:
            raise AssertionError(f"Unexpected SQL: {sql}")

    def fetchone(self):
        return self._one

    def fetchall(self):
        return self._many


class _FakeConn:
    def __init__(self, state: dict):
        self.state = state

    def cursor(self):
        return _FakeForumCursor(self.state)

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

    raw_path, _, raw_query = path.partition("?")
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": raw_path,
        "raw_path": raw_path.encode("ascii"),
        "query_string": raw_query.encode("ascii"),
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


class ForumTests(unittest.TestCase):
    def setUp(self):
        self.state = {"posts": {}, "comments": {}, "votes": [], "reports": []}

    @contextmanager
    def _fake_get_connection(self):
        yield _FakeConn(self.state)

    def test_moderation_blocks_profanity_and_allows_normal_post(self):
        bad = moderation.moderate_text("You are an idiot asshole")
        self.assertFalse(bad.allowed)

        good = moderation.moderate_text("How did you prepare for Goldman Sachs quant rounds?")
        self.assertTrue(good.allowed)

    def test_moderation_uses_openai_when_configured(self):
        class _Resp:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def read(self):
                return json.dumps(
                    {"results": [{"flagged": True, "categories": {"harassment": True}}]}
                ).encode("utf-8")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "sk-test"}, clear=False):
            with patch("urllib.request.urlopen", return_value=_Resp()):
                res = moderation.moderate_text("Targeted harassment message")
                self.assertFalse(res.allowed)
                self.assertEqual(res.provider, "openai")

    def test_forum_post_comment_vote_report_flow(self):
        _, admin_res = _request(
            "POST",
            "/api/auth/admin/login",
            body={"username": "admin", "password": "admin123"},
        )
        auth_hdr = {"Authorization": f"Bearer {admin_res['token']}"}

        with patch.object(forum_routes, "get_connection", self._fake_get_connection):
            # Inappropriate post is blocked before hitting DB.
            blocked_status, blocked = _request(
                "POST",
                "/api/forum/posts",
                headers=auth_hdr,
                body={
                    "title": "Fuck this terrible platform",
                    "body": "spam",
                    "topic": "general",
                    "flair": "Discussion",
                    "isAnonymous": False,
                },
            )
            self.assertEqual(blocked_status, 400)
            self.assertIn("blocked", blocked["detail"].lower())
            self.assertEqual(len(self.state["posts"]), 0)

            # Valid post succeeds.
            created_status, post = _request(
                "POST",
                "/api/forum/posts",
                headers=auth_hdr,
                body={
                    "title": "Jane Street OA prep tips",
                    "body": "Focus on expected value and Markov chains.",
                    "topic": "quant",
                    "flair": "Interview Experience",
                    "isAnonymous": False,
                },
            )
            self.assertEqual(created_status, 201)
            self.assertEqual(post["score"], 0)
            post_id = post["id"]

            # Inappropriate comment is blocked.
            bad_c_status, _ = _request(
                "POST",
                "/api/forum/comments",
                headers=auth_hdr,
                body={
                    "postId": post_id,
                    "parentId": None,
                    "body": "This is bullshit",
                    "isAnonymous": False,
                },
            )
            self.assertEqual(bad_c_status, 400)

            # Valid comment succeeds.
            c_status, comment = _request(
                "POST",
                "/api/forum/comments",
                headers=auth_hdr,
                body={
                    "postId": post_id,
                    "parentId": None,
                    "body": "Thanks for sharing the topics!",
                    "isAnonymous": False,
                },
            )
            self.assertEqual(c_status, 201)
            self.assertEqual(comment["body"], "Thanks for sharing the topics!")

            # Vote toggles score (starts at 0, author can upvote once to 1).
            v_status, vote_res = _request(
                "POST",
                "/api/forum/votes",
                headers=auth_hdr,
                body={"kind": "post", "id": post_id, "value": 1},
            )
            self.assertEqual(v_status, 200)
            self.assertEqual(vote_res["score"], 1)

            # Duplicate report only counts once.
            r1_status, _ = _request(
                "POST",
                "/api/forum/reports",
                headers=auth_hdr,
                body={"kind": "post", "id": post_id, "reason": "spam"},
            )
            r2_status, _ = _request(
                "POST",
                "/api/forum/reports",
                headers=auth_hdr,
                body={"kind": "post", "id": post_id, "reason": "spam"},
            )
            self.assertEqual(r1_status, 201)
            self.assertEqual(r2_status, 201)
            self.assertEqual(self.state["posts"][post_id]["report_count"], 1)

            # List posts & stats reflect saved data.
            list_status, listed = _request("GET", "/api/forum/posts?topic=quant&range=all&sort=new")
            self.assertEqual(list_status, 200)
            self.assertEqual(len(listed["items"]), 1)

            stats_status, stats = _request("GET", "/api/forum/stats", headers=auth_hdr)
            self.assertEqual(stats_status, 200)
            self.assertEqual(stats["posts"], 1)
            self.assertEqual(stats["comments"], 1)


if __name__ == "__main__":
    unittest.main()
