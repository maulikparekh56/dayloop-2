import secrets
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from lib import db as dbmod
from lib.security import client_ip, current_user, limit_or_429, utcnow

router = APIRouter(prefix="/teams", tags=["teams"])

MAX_OWNED = 10
MAX_JOINED = 30
MAX_MEMBERS = 100
INVITE_DAYS = 7
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no 0/O/1/I/L, easy to read out over a call


class TeamCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class JoinRequest(BaseModel):
    code: str = Field(min_length=4, max_length=24)


class TransferRequest(BaseModel):
    user_id: str = Field(min_length=1, max_length=64)


def clean_name(name: str) -> str:
    name = " ".join(name.split())
    if not name:
        raise HTTPException(status_code=422, detail="Team name is required")
    return name


def normalise_code(code: str) -> str:
    return "".join(ch for ch in code.upper() if ch.isalnum())


def pretty_code(code: str) -> str:
    return f"{code[:4]}-{code[4:]}"


async def membership_of(team_id: str, user_id: str):
    return await dbmod.db.memberships.find_one({"team_id": team_id, "user_id": user_id}, {"_id": 0})


async def require_member(team_id: str, user: dict) -> dict:
    """404 (not 403) for non-members, so the existence of other people's teams is not revealed."""
    member = await membership_of(team_id, user["id"])
    if not member:
        raise HTTPException(status_code=404, detail="Team not found.")
    return member


async def team_summary(team: dict, role: str) -> dict:
    count = await dbmod.db.memberships.count_documents({"team_id": team["id"]})
    return {"id": team["id"], "name": team["name"], "role": role, "member_count": count, "created_at": team["created_at"].isoformat() + "Z"}


@router.post("")
async def create_team(body: TeamCreate, user: dict = Depends(current_user)):
    db = dbmod.db
    limit_or_429(f"team-create:{user['id']}", 20, 3600)
    if await db.teams.count_documents({"owner_id": user["id"]}) >= MAX_OWNED:
        raise HTTPException(status_code=400, detail=f"You can create up to {MAX_OWNED} teams.")
    team = {"id": str(uuid.uuid4()), "name": clean_name(body.name), "owner_id": user["id"], "created_at": utcnow()}
    await db.teams.insert_one(dict(team))
    await db.memberships.insert_one({"team_id": team["id"], "user_id": user["id"], "role": "owner", "joined_at": utcnow()})
    return await team_summary(team, "owner")


@router.get("")
async def my_teams(user: dict = Depends(current_user)):
    db = dbmod.db
    memberships = await db.memberships.find({"user_id": user["id"]}, {"_id": 0}).to_list(200)
    result = []
    for member in memberships:
        team = await db.teams.find_one({"id": member["team_id"]}, {"_id": 0})
        if team:
            result.append(await team_summary(team, member["role"]))
    result.sort(key=lambda item: item["created_at"])
    return result


@router.post("/join")
async def join_team(body: JoinRequest, request: Request, user: dict = Depends(current_user)):
    db = dbmod.db
    limit_or_429(f"join-user:{user['id']}", 10, 3600, "Too many wrong codes. Please wait an hour and try again.")
    limit_or_429(f"join-ip:{client_ip(request)}", 30, 3600, "Too many wrong codes. Please wait an hour and try again.")
    bad = HTTPException(status_code=400, detail="That code is not valid or has expired. Ask your teammate for a new one.")
    code = normalise_code(body.code)
    invite = await db.invites.find_one({"code": code, "used_by": None, "expires_at": {"$gt": utcnow()}}, {"_id": 0})
    if not invite:
        raise bad
    team = await db.teams.find_one({"id": invite["team_id"]}, {"_id": 0})
    if not team:
        raise bad
    if await membership_of(team["id"], user["id"]):
        raise HTTPException(status_code=400, detail="You are already in this team.")
    if await db.memberships.count_documents({"user_id": user["id"]}) >= MAX_JOINED:
        raise HTTPException(status_code=400, detail=f"You can be in up to {MAX_JOINED} teams.")
    if await db.memberships.count_documents({"team_id": team["id"]}) >= MAX_MEMBERS:
        raise HTTPException(status_code=400, detail="This team is full.")
    claimed = await db.invites.find_one_and_update({"code": code, "used_by": None, "expires_at": {"$gt": utcnow()}}, {"$set": {"used_by": user["id"], "used_at": utcnow()}})
    if not claimed:  # someone else used it a moment ago
        raise bad
    await db.memberships.insert_one({"team_id": team["id"], "user_id": user["id"], "role": "member", "joined_at": utcnow()})
    return await team_summary(team, "member")


@router.get("/{team_id}")
async def team_detail(team_id: str, user: dict = Depends(current_user)):
    db = dbmod.db
    me = await require_member(team_id, user)
    team = await db.teams.find_one({"id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found.")
    members = []
    async for member in db.memberships.find({"team_id": team_id}, {"_id": 0}).sort("joined_at", 1):
        person = await db.users.find_one({"id": member["user_id"]}, {"_id": 0, "name": 1})
        members.append({"user_id": member["user_id"], "name": (person or {}).get("name", "Former member"), "role": member["role"], "joined_at": member["joined_at"].isoformat() + "Z"})
    return {**(await team_summary(team, me["role"])), "owner_id": team["owner_id"], "members": members, "me": user["id"]}


@router.patch("/{team_id}")
async def rename_team(team_id: str, body: TeamCreate, user: dict = Depends(current_user)):
    me = await require_member(team_id, user)
    if me["role"] != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can rename the team.")
    await dbmod.db.teams.update_one({"id": team_id}, {"$set": {"name": clean_name(body.name)}})
    return {"ok": True}


@router.post("/{team_id}/invites")
async def create_invite(team_id: str, user: dict = Depends(current_user)):
    db = dbmod.db
    await require_member(team_id, user)
    limit_or_429(f"invite:{user['id']}", 30, 3600, "You have created many codes in the last hour. Please wait a little.")
    if await db.invites.count_documents({"team_id": team_id, "created_by": user["id"], "used_by": None, "expires_at": {"$gt": utcnow()}}) >= 20:
        raise HTTPException(status_code=400, detail="You already have 20 unused codes for this team.")
    expires = utcnow() + timedelta(days=INVITE_DAYS)
    for _ in range(5):
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
        if not await db.invites.find_one({"code": code}):
            await db.invites.insert_one({"code": code, "team_id": team_id, "created_by": user["id"], "created_at": utcnow(), "expires_at": expires, "used_by": None, "used_at": None})
            return {"code": pretty_code(code), "expires_at": expires.isoformat() + "Z"}
    raise HTTPException(status_code=500, detail="Could not create a code. Please try again.")


@router.delete("/{team_id}/members/{member_id}")
async def remove_member(team_id: str, member_id: str, user: dict = Depends(current_user)):
    db = dbmod.db
    me = await require_member(team_id, user)
    target = await membership_of(team_id, member_id)
    if not target:
        raise HTTPException(status_code=404, detail="Member not found.")
    if member_id == user["id"]:
        if me["role"] == "owner":
            raise HTTPException(status_code=400, detail="You own this team. Make someone else the owner first, or delete the team.")
    elif me["role"] != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can remove members.")
    await db.memberships.delete_one({"team_id": team_id, "user_id": member_id})
    return {"ok": True}


@router.post("/{team_id}/transfer")
async def transfer_ownership(team_id: str, body: TransferRequest, user: dict = Depends(current_user)):
    db = dbmod.db
    me = await require_member(team_id, user)
    if me["role"] != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can do this.")
    if body.user_id == user["id"] or not await membership_of(team_id, body.user_id):
        raise HTTPException(status_code=400, detail="Choose another member of this team.")
    await db.teams.update_one({"id": team_id}, {"$set": {"owner_id": body.user_id}})
    await db.memberships.update_one({"team_id": team_id, "user_id": body.user_id}, {"$set": {"role": "owner"}})
    await db.memberships.update_one({"team_id": team_id, "user_id": user["id"]}, {"$set": {"role": "member"}})
    return {"ok": True}


@router.delete("/{team_id}")
async def delete_team(team_id: str, user: dict = Depends(current_user)):
    me = await require_member(team_id, user)
    if me["role"] != "owner":
        raise HTTPException(status_code=403, detail="Only the team owner can delete the team.")
    await dbmod.delete_team_content(team_id)
    await dbmod.db.teams.delete_one({"id": team_id})
    return {"ok": True}
