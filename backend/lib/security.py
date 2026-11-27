"""Passwords, session cookie, current-user dependency and a small in-memory rate limiter."""
import logging
import os
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import HTTPException, Request, Response

from lib import db as dbmod

logger = logging.getLogger(__name__)

JWT_SECRET = os.environ.get("JWT_SECRET", "").strip()
if not JWT_SECRET:
    JWT_SECRET = secrets.token_urlsafe(48)
    logger.warning("JWT_SECRET is not set: using a random one, so everyone is signed out whenever the server restarts. Set JWT_SECRET in backend/.env.")
COOKIE_NAME = "planner_session"
SESSION_DAYS = 30


def utcnow() -> datetime:
    """Naive UTC, the form MongoDB hands back, so comparisons never mix aware and naive values."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode()[:72], hashed.encode())
    except ValueError:
        return False


def make_token(user: dict) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode({"sub": user["id"], "tv": user.get("token_version", 0), "iat": now, "exp": now + timedelta(days=SESSION_DAYS)}, JWT_SECRET, algorithm="HS256")


def set_session(response: Response, request: Request, user: dict) -> None:
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto", "").lower() == "https"
    response.set_cookie(COOKIE_NAME, make_token(user), max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax", secure=secure, path="/")


def clear_session(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/")


async def current_user(request: Request) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Please sign in.")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Please sign in again.")
    user = await dbmod.db.users.find_one({"id": payload.get("sub")}, {"_id": 0})
    if not user or user.get("token_version", 0) != payload.get("tv", 0):
        raise HTTPException(status_code=401, detail="Please sign in again.")
    return user


_hits: dict = defaultdict(deque)


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


def allow(key: str, limit: int, window_seconds: int) -> bool:
    now = time.monotonic()
    queue = _hits[key]
    while queue and now - queue[0] > window_seconds:
        queue.popleft()
    if len(queue) >= limit:
        return False
    queue.append(now)
    if len(_hits) > 20000:  # keep memory bounded
        for stale in [k for k, q in _hits.items() if not q or now - q[-1] > window_seconds][:5000]:
            _hits.pop(stale, None)
    return True


def limit_or_429(key: str, limit: int, window_seconds: int, message: str = "Too many attempts. Please wait a few minutes and try again.") -> None:
    if not allow(key, limit, window_seconds):
        raise HTTPException(status_code=429, detail=message)
