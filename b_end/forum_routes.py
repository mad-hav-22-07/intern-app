"""FastAPI router for the Neon-backed shared campus forum and content moderation."""

from __future__ import annotations

import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from b_end.db import DatabaseConfigError, get_connection
from b_end.moderation import moderate_text
from b_end.security import AuthUser, get_current_user

logger = logging.getLogger("intern_app.forum")

router = APIRouter(prefix="/api/forum", tags=["forum"])

DELETED_BODY = "[removed by the author]"
TITLE_MIN = 5
TITLE_MAX = 200
BODY_MAX = 8000
COMMENT_MAX = 4000


class NewPostRequest(BaseModel):
    title: str = Field(min_length=1, max_length=TITLE_MAX)
    body: str = Field(default="", max_length=BODY_MAX)
    topic: str = Field(min_length=1, max_length=40)
    flair: str = Field(min_length=1, max_length=60)
    isAnonymous: bool = False


class EditPostRequest(BaseModel):
    title: str = Field(min_length=1, max_length=TITLE_MAX)
    body: str = Field(default="", max_length=BODY_MAX)
    topic: str = Field(min_length=1, max_length=40)
    flair: str = Field(min_length=1, max_length=60)


class NewCommentRequest(BaseModel):
    postId: str = Field(min_length=1)
    parentId: str | None = None
    body: str = Field(min_length=1, max_length=COMMENT_MAX)
    isAnonymous: bool = False


class EditCommentRequest(BaseModel):
    body: str = Field(min_length=1, max_length=COMMENT_MAX)


class VoteRequest(BaseModel):
    kind: Literal["post", "comment"]
    id: str = Field(min_length=1)
    value: Literal[1, -1]


class AcceptAnswerRequest(BaseModel):
    commentId: str | None = None


class ReportRequest(BaseModel):
    kind: Literal["post", "comment"]
    id: str = Field(min_length=1)
    reason: str = Field(default="other", max_length=200)


def _iso(val: Any) -> str:
    if hasattr(val, "isoformat"):
        return val.isoformat()
    return str(val)


def _to_post(row: dict) -> dict[str, Any]:
    return {
        "id": str(row["id"]),
        "title": row["title"],
        "body": row["body"],
        "topic": row["topic"],
        "flair": row["flair"],
        "authorName": row["author_name"],
        "authorRoll": row["author_roll"],
        "authorKey": row["author_key"],
        "isAnonymous": bool(row["is_anonymous"]),
        "pinned": bool(row["pinned"]),
        "score": int(row["score"]),
        "commentCount": int(row["comment_count"]),
        "reportCount": int(row["report_count"]),
        "acceptedCommentId": str(row["accepted_comment_id"]) if row["accepted_comment_id"] else None,
        "createdAt": _iso(row["created_at"]),
        "editedAt": _iso(row["edited_at"]) if row["edited_at"] else None,
    }


def _to_comment(row: dict) -> dict[str, Any]:
    return {
        "id": str(row["id"]),
        "postId": str(row["post_id"]),
        "parentId": str(row["parent_id"]) if row["parent_id"] else None,
        "body": row["body"],
        "authorName": row["author_name"],
        "authorRoll": row["author_roll"],
        "authorKey": row["author_key"],
        "isAnonymous": bool(row["is_anonymous"]),
        "score": int(row["score"]),
        "createdAt": _iso(row["created_at"]),
        "editedAt": _iso(row["edited_at"]) if row["edited_at"] else None,
        "deleted": bool(row["deleted"]),
        "replies": [],
    }


def _hot_score(score: int, created_at: Any) -> float:
    if isinstance(created_at, str):
        dt = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    else:
        dt = created_at
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    hours = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds() / 3600.0)
    return score / math.pow(hours + 2.0, 1.4)


def _db_err(exc: Exception) -> HTTPException:
    if isinstance(exc, DatabaseConfigError):
        return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    logger.exception("Forum database error")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Could not reach the PostgreSQL database. Check DATABASE_URL in b_end/.env.",
    )


def _enforce_moderation(text: str) -> None:
    res = moderate_text(text)
    if not res.allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=res.reason or "Content blocked by automated moderation.",
        )


@router.get("/posts")
def list_posts(
    topic: str = Query(default="all"),
    range: Literal["today", "week", "all"] = Query(default="week"),
    sort: Literal["hot", "new", "top"] = Query(default="hot"),
    query: str = Query(default=""),
):
    clauses: list[str] = []
    params: list[Any] = []

    if topic != "all":
        clauses.append("topic = %s")
        params.append(topic)

    if range != "all":
        hours = 24 if range == "today" else 24 * 7
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        clauses.append("created_at >= %s")
        params.append(cutoff)

    term = query.strip()
    if term:
        clauses.append(
            "(title ILIKE %s OR body ILIKE %s OR flair ILIKE %s OR author_name ILIKE %s)"
        )
        like = f"%{term}%"
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    order_sql = "score DESC, created_at DESC" if sort == "top" else "created_at DESC"

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT id, title, body, topic, flair, author_name, author_roll, author_key,
                           is_anonymous, pinned, score, comment_count, report_count,
                           accepted_comment_id, created_at, edited_at
                    FROM forum_posts
                    {where_sql}
                    ORDER BY {order_sql}
                    LIMIT 200
                    """,
                    tuple(params),
                )
                rows = cur.fetchall()
    except Exception as exc:
        raise _db_err(exc) from exc

    posts = [_to_post(r) for r in rows]
    if sort == "hot":
        posts.sort(
            key=lambda p: (1 if p["pinned"] else 0, _hot_score(p["score"], p["createdAt"])),
            reverse=True,
        )
    elif sort == "top":
        posts.sort(key=lambda p: (1 if p["pinned"] else 0, p["score"]), reverse=True)
    else:
        posts.sort(key=lambda p: (1 if p["pinned"] else 0, p["createdAt"]), reverse=True)

    return {"items": posts}


@router.get("/topics")
def topic_counts():
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT topic, COUNT(*)::int AS cnt FROM forum_posts GROUP BY topic"
                )
                rows = cur.fetchall()
    except Exception as exc:
        raise _db_err(exc) from exc

    return {"counts": {r["topic"]: int(r["cnt"]) for r in rows}}


@router.get("/posts/{post_id}")
def get_post(post_id: str):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, title, body, topic, flair, author_name, author_roll, author_key,
                           is_anonymous, pinned, score, comment_count, report_count,
                           accepted_comment_id, created_at, edited_at
                    FROM forum_posts
                    WHERE id = %s
                    """,
                    (post_id,),
                )
                post_row = cur.fetchone()
                if not post_row:
                    raise HTTPException(status_code=404, detail="Post not found.")
                cur.execute(
                    """
                    SELECT id, post_id, parent_id, body, author_name, author_roll, author_key,
                           is_anonymous, score, created_at, edited_at, deleted
                    FROM forum_comments
                    WHERE post_id = %s
                    ORDER BY created_at ASC
                    """,
                    (post_id,),
                )
                comment_rows = cur.fetchall()
    except HTTPException:
        raise
    except psycopg.errors.InvalidTextRepresentation:
        raise HTTPException(status_code=404, detail="Post not found.")
    except Exception as exc:
        raise _db_err(exc) from exc

    return {
        "post": _to_post(post_row),
        "comments": [_to_comment(c) for c in comment_rows],
    }


@router.post("/posts", status_code=201)
def create_post(body: NewPostRequest, user: AuthUser = Depends(get_current_user)):
    title = body.title.strip()
    content = body.body.strip()
    if len(title) < TITLE_MIN:
        raise HTTPException(status_code=400, detail=f"Title must be at least {TITLE_MIN} characters.")

    _enforce_moderation(f"{title}\n\n{content}")

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO forum_posts (
                        title, body, topic, flair, author_name, author_roll, author_key, is_anonymous
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id, title, body, topic, flair, author_name, author_roll, author_key,
                              is_anonymous, pinned, score, comment_count, report_count,
                              accepted_comment_id, created_at, edited_at
                    """,
                    (
                        title,
                        content,
                        body.topic,
                        body.flair,
                        user.name,
                        user.rollNo,
                        user.id,
                        body.isAnonymous,
                    ),
                )
                row = cur.fetchone()
            conn.commit()
    except Exception as exc:
        raise _db_err(exc) from exc

    return _to_post(row)


@router.patch("/posts/{post_id}")
def update_post(
    post_id: str,
    body: EditPostRequest,
    user: AuthUser = Depends(get_current_user),
):
    title = body.title.strip()
    content = body.body.strip()
    if len(title) < TITLE_MIN:
        raise HTTPException(status_code=400, detail=f"Title must be at least {TITLE_MIN} characters.")

    _enforce_moderation(f"{title}\n\n{content}")

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT author_key FROM forum_posts WHERE id = %s", (post_id,))
                existing = cur.fetchone()
                if not existing:
                    raise HTTPException(status_code=404, detail="Post not found.")
                if existing["author_key"] != user.id and not user.isAdmin:
                    raise HTTPException(status_code=403, detail="Only the author can edit this post.")
                cur.execute(
                    """
                    UPDATE forum_posts
                    SET title = %s, body = %s, topic = %s, flair = %s, edited_at = NOW()
                    WHERE id = %s
                    RETURNING id, title, body, topic, flair, author_name, author_roll, author_key,
                              is_anonymous, pinned, score, comment_count, report_count,
                              accepted_comment_id, created_at, edited_at
                    """,
                    (title, content, body.topic, body.flair, post_id),
                )
                row = cur.fetchone()
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc

    return _to_post(row)


@router.delete("/posts/{post_id}", status_code=204)
def delete_post(post_id: str, user: AuthUser = Depends(get_current_user)):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT author_key FROM forum_posts WHERE id = %s", (post_id,))
                existing = cur.fetchone()
                if not existing:
                    raise HTTPException(status_code=404, detail="Post not found.")
                if existing["author_key"] != user.id and not user.isAdmin:
                    raise HTTPException(status_code=403, detail="Only the author can delete this post.")
                cur.execute("DELETE FROM forum_posts WHERE id = %s", (post_id,))
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc


@router.post("/comments", status_code=201)
def create_comment(body: NewCommentRequest, user: AuthUser = Depends(get_current_user)):
    content = body.body.strip()
    if not content:
        raise HTTPException(status_code=400, detail="Comment cannot be empty.")

    _enforce_moderation(content)

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM forum_posts WHERE id = %s", (body.postId,))
                if not cur.fetchone():
                    raise HTTPException(status_code=404, detail="Post not found.")
                cur.execute(
                    """
                    INSERT INTO forum_comments (
                        post_id, parent_id, body, author_name, author_roll, author_key, is_anonymous
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    RETURNING id, post_id, parent_id, body, author_name, author_roll, author_key,
                              is_anonymous, score, created_at, edited_at, deleted
                    """,
                    (
                        body.postId,
                        body.parentId,
                        content,
                        user.name,
                        user.rollNo,
                        user.id,
                        body.isAnonymous,
                    ),
                )
                row = cur.fetchone()
                cur.execute(
                    "UPDATE forum_posts SET comment_count = comment_count + 1 WHERE id = %s",
                    (body.postId,),
                )
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc

    return _to_comment(row)


@router.patch("/comments/{comment_id}")
def update_comment(
    comment_id: str,
    body: EditCommentRequest,
    user: AuthUser = Depends(get_current_user),
):
    content = body.body.strip()
    if not content:
        raise HTTPException(status_code=400, detail="Comment cannot be empty.")

    _enforce_moderation(content)

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT author_key, deleted FROM forum_comments WHERE id = %s",
                    (comment_id,),
                )
                existing = cur.fetchone()
                if not existing or existing["deleted"]:
                    raise HTTPException(status_code=404, detail="Comment not found.")
                if existing["author_key"] != user.id and not user.isAdmin:
                    raise HTTPException(status_code=403, detail="Only the author can edit this comment.")
                cur.execute(
                    """
                    UPDATE forum_comments
                    SET body = %s, edited_at = NOW()
                    WHERE id = %s
                    RETURNING id, post_id, parent_id, body, author_name, author_roll, author_key,
                              is_anonymous, score, created_at, edited_at, deleted
                    """,
                    (content, comment_id),
                )
                row = cur.fetchone()
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc

    return _to_comment(row)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(comment_id: str, user: AuthUser = Depends(get_current_user)):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT post_id, author_key FROM forum_comments WHERE id = %s",
                    (comment_id,),
                )
                existing = cur.fetchone()
                if not existing:
                    raise HTTPException(status_code=404, detail="Comment not found.")
                if existing["author_key"] != user.id and not user.isAdmin:
                    raise HTTPException(status_code=403, detail="Only the author can delete this comment.")

                cur.execute(
                    "SELECT 1 FROM forum_comments WHERE parent_id = %s LIMIT 1",
                    (comment_id,),
                )
                has_replies = cur.fetchone() is not None
                if has_replies:
                    cur.execute(
                        "UPDATE forum_comments SET deleted = TRUE, body = %s WHERE id = %s",
                        (DELETED_BODY, comment_id),
                    )
                else:
                    cur.execute("DELETE FROM forum_comments WHERE id = %s", (comment_id,))
                    cur.execute(
                        "UPDATE forum_posts SET comment_count = GREATEST(0, comment_count - 1) WHERE id = %s",
                        (existing["post_id"],),
                    )
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc


@router.get("/votes")
def my_votes(user: AuthUser = Depends(get_current_user)):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT post_id, comment_id, value
                    FROM forum_votes
                    WHERE voter_key = %s
                    """,
                    (user.id,),
                )
                rows = cur.fetchall()
    except Exception as exc:
        raise _db_err(exc) from exc

    votes: dict[str, int] = {}
    for r in rows:
        target_id = r["post_id"] or r["comment_id"]
        if target_id:
            votes[str(target_id)] = int(r["value"])
    return {"votes": votes}


@router.post("/votes")
def cast_vote(body: VoteRequest, user: AuthUser = Depends(get_current_user)):
    col = "post_id" if body.kind == "post" else "comment_id"
    table = "forum_posts" if body.kind == "post" else "forum_comments"

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"SELECT id, value FROM forum_votes WHERE voter_key = %s AND {col} = %s",
                    (user.id, body.id),
                )
                existing = cur.fetchone()

                if existing:
                    old_val = int(existing["value"])
                    if old_val == body.value:
                        cur.execute("DELETE FROM forum_votes WHERE id = %s", (existing["id"],))
                        delta = -old_val
                        new_val = 0
                    else:
                        cur.execute(
                            "UPDATE forum_votes SET value = %s WHERE id = %s",
                            (body.value, existing["id"]),
                        )
                        delta = body.value - old_val
                        new_val = body.value
                else:
                    cur.execute(
                        f"INSERT INTO forum_votes (voter_key, {col}, value) VALUES (%s, %s, %s)",
                        (user.id, body.id, body.value),
                    )
                    delta = body.value
                    new_val = body.value

                cur.execute(
                    f"UPDATE {table} SET score = score + %s WHERE id = %s RETURNING score",
                    (delta, body.id),
                )
                updated = cur.fetchone()
                if not updated:
                    raise HTTPException(status_code=404, detail="Target not found.")
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc

    return {"score": int(updated["score"]), "value": new_val}


@router.post("/posts/{post_id}/accept")
def accept_answer(
    post_id: str,
    body: AcceptAnswerRequest,
    user: AuthUser = Depends(get_current_user),
):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT author_key FROM forum_posts WHERE id = %s", (post_id,))
                existing = cur.fetchone()
                if not existing:
                    raise HTTPException(status_code=404, detail="Post not found.")
                if existing["author_key"] != user.id and not user.isAdmin:
                    raise HTTPException(status_code=403, detail="Only the post author can accept an answer.")
                cur.execute(
                    "UPDATE forum_posts SET accepted_comment_id = %s WHERE id = %s",
                    (body.commentId, post_id),
                )
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise _db_err(exc) from exc

    return {"acceptedCommentId": body.commentId}


@router.post("/reports", status_code=201)
def report_target(body: ReportRequest, user: AuthUser = Depends(get_current_user)):
    col = "post_id" if body.kind == "post" else "comment_id"
    conflict_target = "(reporter_key, post_id) WHERE post_id IS NOT NULL" if body.kind == "post" else "(reporter_key, comment_id) WHERE comment_id IS NOT NULL"

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    INSERT INTO forum_reports (reporter_key, {col}, reason)
                    VALUES (%s, %s, %s)
                    ON CONFLICT {conflict_target} DO NOTHING
                    RETURNING id
                    """,
                    (user.id, body.id, body.reason),
                )
                inserted = cur.fetchone()
                if inserted and body.kind == "post":
                    cur.execute(
                        "UPDATE forum_posts SET report_count = report_count + 1 WHERE id = %s",
                        (body.id,),
                    )
            conn.commit()
    except Exception as exc:
        raise _db_err(exc) from exc

    return {"reported": True}


@router.get("/reports/mine")
def my_reports(user: AuthUser = Depends(get_current_user)):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT post_id, comment_id FROM forum_reports WHERE reporter_key = %s",
                    (user.id,),
                )
                rows = cur.fetchall()
    except Exception as exc:
        raise _db_err(exc) from exc

    ids = [str(r["post_id"] or r["comment_id"]) for r in rows if r["post_id"] or r["comment_id"]]
    return {"ids": ids}


@router.get("/stats")
def my_stats(user: AuthUser = Depends(get_current_user)):
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT score FROM forum_posts WHERE author_key = %s",
                    (user.id,),
                )
                posts = cur.fetchall()
                cur.execute(
                    "SELECT score FROM forum_comments WHERE author_key = %s AND deleted = FALSE",
                    (user.id,),
                )
                comments = cur.fetchall()
    except Exception as exc:
        raise _db_err(exc) from exc

    karma = sum(int(r["score"]) for r in posts) + sum(int(r["score"]) for r in comments)
    return {"posts": len(posts), "comments": len(comments), "karma": karma}
