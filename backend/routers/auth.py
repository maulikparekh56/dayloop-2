import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, field_validator

from lib import db as dbmod
from lib.security import clear_session, client_ip, current_user, hash_password, limit_or_429, set_session, utcnow, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=60)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("Name is required")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class PasswordChange(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class DeleteAccount(BaseModel):
    password: str = Field(max_length=128)


def public_user(user: dict) -> dict:
    return {"id": user["id"], "email": user["email"], "name": user["name"]}


@router.post("/signup")
async def signup(body: SignupRequest, request: Request, response: Response):
    limit_or_429(f"signup:{client_ip(request)}", 10, 3600)
    email = body.email.lower()
    if await dbmod.db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="An account with this email already exists. Try signing in.")
    user = {"id": str(uuid.uuid4()), "email": email, "name": body.name, "password_hash": hash_password(body.password), "token_version": 0, "seq": 0, "created_at": utcnow()}
    await dbmod.db.users.insert_one(dict(user))
    set_session(response, request, user)
    return public_user(user)


@router.post("/login")
async def login(body: LoginRequest, request: Request, response: Response):
    email = body.email.lower()
    limit_or_429(f"login-ip:{client_ip(request)}", 30, 600)
    limit_or_429(f"login-email:{email}", 8, 600)
    user = await dbmod.db.users.find_one({"email": email}, {"_id": 0})
    # Always run one bcrypt check so a wrong email and a wrong password take the same time.
    ok = verify_password(body.password, user["password_hash"] if user else "$2b$12$C6UzMDM.H6dfI/f/IKcEeO5J7ZtU3kU0v8yqk5B0yqK0b6w8o3x1W")
    if not user or not ok:
        raise HTTPException(status_code=401, detail="Wrong email or password.")
    set_session(response, request, user)
    return public_user(user)


@router.post("/logout")
async def logout(response: Response):
    clear_session(response)
    return {"ok": True}


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return public_user(user)


@router.patch("/me")
async def update_me(body: ProfileUpdate, user: dict = Depends(current_user)):
    name = " ".join(body.name.split())
    if not name:
        raise HTTPException(status_code=422, detail="Name is required")
    await dbmod.db.users.update_one({"id": user["id"]}, {"$set": {"name": name}})
    return {**public_user(user), "name": name}


@router.post("/password")
async def change_password(body: PasswordChange, request: Request, response: Response, user: dict = Depends(current_user)):
    limit_or_429(f"pw:{user['id']}", 8, 600)
    if not verify_password(body.current_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is wrong.")
    version = user.get("token_version", 0) + 1  # signs out every other device
    await dbmod.db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password), "token_version": version}})
    set_session(response, request, {**user, "token_version": version})
    return {"ok": True}


@router.post("/delete")
async def delete_account(body: DeleteAccount, response: Response, user: dict = Depends(current_user)):
    """Deletes the account and everything personal. Teams: ownership passes to the longest-standing member, or the team is deleted if nobody else is in it."""
    limit_or_429(f"del:{user['id']}", 5, 600)
    if not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Password is wrong.")
    db = dbmod.db
    uid = user["id"]
    async for team in db.teams.find({"owner_id": uid}, {"_id": 0}):
        others = await db.memberships.find({"team_id": team["id"], "user_id": {"$ne": uid}}, {"_id": 0}).sort("joined_at", 1).to_list(1)
        if others:
            await db.teams.update_one({"id": team["id"]}, {"$set": {"owner_id": others[0]["user_id"]}})
            await db.memberships.update_one({"team_id": team["id"], "user_id": others[0]["user_id"]}, {"$set": {"role": "owner"}})
        else:
            await dbmod.delete_team_content(team["id"])
            await db.teams.delete_one({"id": team["id"]})
    await db.memberships.delete_many({"user_id": uid})
    await db.personal_docs.delete_many({"user_id": uid})
    await db.users.delete_one({"id": uid})
    clear_session(response)
    return {"ok": True}
