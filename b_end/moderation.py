"""Automated content moderation for forum posts and comments.

Uses OpenAI's free Moderation endpoint when OPENAI_API_KEY is set, or Gemini's
safety/moderation check when GEMINI_API_KEY is set, and always enforces a fast
local spam/abuse fallback filter so inappropriate content is blocked even
without an external API key.
"""

from __future__ import annotations

import json
import logging
import os
import re
import urllib.error
import urllib.request
from dataclasses import dataclass

logger = logging.getLogger("intern_app.moderation")

_LOCAL_BLOCK_PATTERNS = [
    re.compile(r"\b(fuck|shit|bullshit|bitch|asshole|bastard|dick|cunt|slut|whore)\b", re.IGNORECASE),
    re.compile(r"\b(kill yourself|kys|go die)\b", re.IGNORECASE),
    re.compile(r"\b(nigger|faggot|retard)\b", re.IGNORECASE),
    re.compile(r"\b(buy followers|free crypto|telegram\.me/|wa\.me/\d+.*(?:earn|loan|casino))\b", re.IGNORECASE),
]


@dataclass(frozen=True)
class ModerationResult:
    allowed: bool
    reason: str | None = None
    provider: str = "local"


def _local_filter(text: str) -> ModerationResult:
    for pattern in _LOCAL_BLOCK_PATTERNS:
        if pattern.search(text):
            return ModerationResult(
                allowed=False,
                reason="Your post contains abusive, hateful, or spam content and was blocked by the content filter.",
                provider="local",
            )
    return ModerationResult(allowed=True, provider="local")


def _moderate_openai(text: str, api_key: str) -> ModerationResult | None:
    req = urllib.request.Request(
        "https://api.openai.com/v1/moderations",
        data=json.dumps({"model": "omni-moderation-latest", "input": text}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        results = payload.get("results") or []
        if results and results[0].get("flagged"):
            cats = results[0].get("categories") or {}
            flagged_names = [k.replace("/", " / ") for k, v in cats.items() if v]
            detail = f" ({', '.join(flagged_names[:3])})" if flagged_names else ""
            return ModerationResult(
                allowed=False,
                reason=f"Blocked by automated moderation{detail}. Please keep discussions respectful and on-topic.",
                provider="openai",
            )
        return ModerationResult(allowed=True, provider="openai")
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        logger.warning("OpenAI moderation check failed, falling back: %s", exc)
        return None


def _moderate_gemini(text: str, api_key: str) -> ModerationResult | None:
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={api_key}"
    )
    body = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": (
                            "You are a campus forum content moderator. Reply with ONLY JSON "
                            '{"flagged": true|false, "reason": "short reason"}. '
                            "Flag hate speech, harassment, slurs, explicit sexual content, "
                            "self-harm encouragement, or obvious spam/scams. Do not flag normal "
                            "college/internship discussion.\n\nText:\n" + text
                        )
                    }
                ],
            }
        ],
        "generationConfig": {"temperature": 0, "maxOutputTokens": 80},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        prompt_fb = payload.get("promptFeedback") or {}
        if prompt_fb.get("blockReason"):
            return ModerationResult(
                allowed=False,
                reason="Blocked by Gemini safety filter. Please keep discussions respectful.",
                provider="gemini",
            )

        candidates = payload.get("candidates") or []
        if candidates:
            cand = candidates[0]
            if cand.get("finishReason") == "SAFETY":
                return ModerationResult(
                    allowed=False,
                    reason="Blocked by Gemini safety filter. Please keep discussions respectful.",
                    provider="gemini",
                )
            parts = (cand.get("content") or {}).get("parts") or []
            raw_text = "".join(p.get("text", "") for p in parts).strip()
            match = re.search(r"\{.*\}", raw_text, re.DOTALL)
            if match:
                parsed = json.loads(match.group(0))
                if parsed.get("flagged"):
                    reason = str(parsed.get("reason") or "Inappropriate content")
                    return ModerationResult(
                        allowed=False,
                        reason=f"Blocked by automated moderation: {reason}",
                        provider="gemini",
                    )
        return ModerationResult(allowed=True, provider="gemini")
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        logger.warning("Gemini moderation check failed, falling back: %s", exc)
        return None


def moderate_text(text: str) -> ModerationResult:
    """Check text through configured external moderation API, then local fallback."""
    clean = text.strip()
    if not clean:
        return ModerationResult(allowed=True, provider="local")

    local_res = _local_filter(clean)
    if not local_res.allowed:
        return local_res

    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if openai_key:
        res = _moderate_openai(clean, openai_key)
        if res is not None:
            return res

    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if gemini_key:
        res = _moderate_gemini(clean, gemini_key)
        if res is not None:
            return res

    return ModerationResult(allowed=True, provider="local")
