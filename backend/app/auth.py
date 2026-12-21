"""Lightweight optional JWT authentication helper for Supabase Auth tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any, Optional

from fastapi import Header


def _b64url_decode(segment: str) -> bytes:
    """Decode an unpadded base64url JWT segment."""
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(f"{segment}{padding}".encode("ascii"))


def verify_supabase_jwt(token: str, secret: str) -> Optional[dict[str, Any]]:
    """Verify an HS256 Supabase JWT and extract user identity claims cleanly."""
    parts = token.split(".")
    if len(parts) != 3 or not all(parts):
        return None

    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64))
        if not isinstance(header, dict) or header.get("alg") != "HS256":
            return None

        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        claims = json.loads(_b64url_decode(payload_b64))
        if not isinstance(claims, dict):
            return None

        now = time.time()
        exp = claims.get("exp")
        if exp is not None:
            if not isinstance(exp, (int, float)) or float(exp) < now:
                return None

        nbf = claims.get("nbf")
        if nbf is not None:
            if not isinstance(nbf, (int, float)) or float(nbf) > now + 30:
                return None

        sub = claims.get("sub")
        if not isinstance(sub, str) or not sub.strip():
            return None

        email = claims.get("email")
        return {
            "sub": sub,
            "email": email if isinstance(email, str) else None,
            "role": claims.get("role") if isinstance(claims.get("role"), str) else None,
        }
    except Exception:
        return None


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
) -> Optional[dict[str, Any]]:
    """FastAPI dependency returning verified JWT user claims or None for guests/unconfigured servers."""
    secret = os.environ.get("SUPABASE_JWT_SECRET", "").strip()
    if not secret or not authorization:
        return None

    parts = authorization.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None

    token = parts[1].strip()
    if not token:
        return None

    return verify_supabase_jwt(token, secret)
