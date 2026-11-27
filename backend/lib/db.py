"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("email", ASCENDING)], name="email_unique", unique=True), IndexModel([("id", ASCENDING)], name="id_unique", unique=True)],
    "personal_docs": [IndexModel([("user_id", ASCENDING), ("store", ASCENDING), ("id", ASCENDING)], name="doc_unique", unique=True), IndexModel([("user_id", ASCENDING), ("seq", ASCENDING)], name="user_seq")],
    "teams": [IndexModel([("id", ASCENDING)], name="id_unique", unique=True), IndexModel([("owner_id", ASCENDING)], name="owner")],
    "memberships": [IndexModel([("team_id", ASCENDING), ("user_id", ASCENDING)], name="member_unique", unique=True), IndexModel([("user_id", ASCENDING)], name="by_user")],
    "invites": [IndexModel([("code", ASCENDING)], name="code_unique", unique=True), IndexModel([("expires_at", ASCENDING)], name="expiry_ttl", expireAfterSeconds=30 * 86400)],
}


async def delete_team_content(team_id: str) -> None:
    """Everything that belongs to a team. Later team features (goals, chat) add their collections here."""
    await db.memberships.delete_many({"team_id": team_id})
    await db.invites.delete_many({"team_id": team_id})


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
