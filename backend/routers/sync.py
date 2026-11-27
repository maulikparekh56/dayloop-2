"""Private per-user sync of the personal planner. Every query is filtered by the signed-in user's id; nothing here is reachable from a team."""
import json
import time
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from lib import db as dbmod
from lib.security import current_user

router = APIRouter(prefix="/sync", tags=["sync"])

Store = Literal["categories", "entries", "settings", "tasks", "goalSections", "goalEntries"]
MAX_DOC_BYTES = 1_800_000
MAX_BATCH = 200


class SyncDoc(BaseModel):
    store: Store
    id: str = Field(min_length=1, max_length=120)
    ts: int = Field(ge=0)
    deleted: bool = False
    data: Optional[dict] = None


class PushRequest(BaseModel):
    docs: list[SyncDoc] = Field(max_length=MAX_BATCH)


@router.post("/push")
async def push(body: PushRequest, user: dict = Depends(current_user)):
    db = dbmod.db
    accepted, rejected = 0, []
    horizon = int(time.time() * 1000) + 24 * 3600 * 1000
    for doc in body.docs:
        if doc.data is not None and len(json.dumps(doc.data)) > MAX_DOC_BYTES:
            rejected.append({"store": doc.store, "id": doc.id, "reason": "too_large"})
            continue
        ts = min(doc.ts, horizon)
        key = {"user_id": user["id"], "store": doc.store, "id": doc.id}
        existing = await db.personal_docs.find_one(key, {"ts": 1})
        if existing and existing.get("ts", 0) > ts:
            continue  # the server already has a newer version; the client will receive it on its next pull
        updated = await db.users.find_one_and_update({"id": user["id"]}, {"$inc": {"seq": 1}}, return_document=True, projection={"seq": 1})
        await db.personal_docs.update_one(key, {"$set": {"ts": ts, "deleted": doc.deleted, "data": None if doc.deleted else doc.data, "seq": updated["seq"]}}, upsert=True)
        accepted += 1
    return {"accepted": accepted, "rejected": rejected}


@router.get("/pull")
async def pull(since: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=200), user: dict = Depends(current_user)):
    rows = await dbmod.db.personal_docs.find({"user_id": user["id"], "seq": {"$gt": since}}, {"_id": 0, "user_id": 0}).sort("seq", 1).to_list(limit + 1)
    more = len(rows) > limit
    rows = rows[:limit]
    return {"docs": rows, "cursor": rows[-1]["seq"] if rows else since, "more": more}
