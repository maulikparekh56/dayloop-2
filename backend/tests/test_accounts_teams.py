"""In-process tests (mongomock) for accounts, private sync, teams and invite codes. Run: pytest -n 0 tests/test_accounts_teams.py"""
import os
import sys
from datetime import timedelta

import httpx
import pytest
import pytest_asyncio
from mongomock_motor import AsyncMongoMockClient

os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "test_db")
os.environ["JWT_SECRET"] = "test-secret"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import lib.db as dbmod  # noqa: E402
from lib import security  # noqa: E402

mock_client = AsyncMongoMockClient()
dbmod.client = mock_client
dbmod.db = mock_client["test_db"]
import server  # noqa: E402


@pytest_asyncio.fixture
async def make_client():
    security._hits.clear()
    for name in await dbmod.db.list_collection_names():
        await dbmod.db[name].delete_many({})
    clients = []

    def factory():
        c = httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://test/api")
        clients.append(c)
        return c

    yield factory
    for c in clients:
        await c.aclose()


async def signup(c, email, name="Asha", password="correct horse"):
    r = await c.post("/auth/signup", json={"email": email, "password": password, "name": name})
    assert r.status_code == 200, r.text
    return r.json()


async def test_auth_flow(make_client):
    a = make_client()
    assert (await a.get("/auth/me")).status_code == 401
    user = await signup(a, "Asha@Example.com")
    assert user["email"] == "asha@example.com"
    assert "password" not in str(user)
    assert (await a.get("/auth/me")).json()["name"] == "Asha"
    assert (await make_client().post("/auth/signup", json={"email": "asha@example.com", "password": "another pass", "name": "X"})).status_code == 409
    assert (await make_client().post("/auth/signup", json={"email": "a@b.com", "password": "short", "name": "X"})).status_code == 422
    cookie = a.cookies.get(security.COOKIE_NAME)
    assert cookie
    await a.post("/auth/logout")
    assert (await a.get("/auth/me")).status_code == 401
    b = make_client()
    assert (await b.post("/auth/login", json={"email": "asha@example.com", "password": "wrong password"})).status_code == 401
    assert (await b.post("/auth/login", json={"email": "ASHA@example.com", "password": "correct horse"})).status_code == 200
    assert (await b.get("/auth/me")).status_code == 200
    # password change signs out other devices
    c = make_client()
    await c.post("/auth/login", json={"email": "asha@example.com", "password": "correct horse"})
    assert (await b.post("/auth/password", json={"current_password": "correct horse", "new_password": "new password 1"})).status_code == 200
    assert (await c.get("/auth/me")).status_code == 401
    assert (await b.get("/auth/me")).status_code == 200


async def test_login_rate_limit(make_client):
    a = make_client()
    await signup(a, "r@example.com")
    for _ in range(8):
        await make_client().post("/auth/login", json={"email": "r@example.com", "password": "nope nope"})
    assert (await make_client().post("/auth/login", json={"email": "r@example.com", "password": "correct horse"})).status_code == 429


async def test_sync_is_private_and_lww(make_client):
    a, b = make_client(), make_client()
    await signup(a, "a@example.com", "A")
    await signup(b, "b@example.com", "B")
    doc = {"store": "entries", "id": "2026-11-27", "ts": 1000, "data": {"date": "2026-11-27", "time": "", "items": [{"categoryId": "cat_1", "note": "secret note", "done": False}]}}
    assert (await a.post("/sync/push", json={"docs": [doc]})).json()["accepted"] == 1
    pulled = (await a.get("/sync/pull?since=0")).json()
    assert len(pulled["docs"]) == 1 and pulled["cursor"] == 1 and pulled["docs"][0]["data"]["items"][0]["note"] == "secret note"
    assert (await b.get("/sync/pull?since=0")).json()["docs"] == []          # other user sees nothing
    assert (await make_client().get("/sync/pull?since=0")).status_code == 401  # anonymous sees nothing
    # older write is ignored, newer wins, delete leaves a tombstone
    assert (await a.post("/sync/push", json={"docs": [{**doc, "ts": 500, "data": {"x": 1}}]})).json()["accepted"] == 0
    assert (await a.post("/sync/push", json={"docs": [{**doc, "ts": 2000, "data": {"x": 2}}]})).json()["accepted"] == 1
    assert (await a.post("/sync/push", json={"docs": [{"store": "entries", "id": "2026-11-27", "ts": 3000, "deleted": True}]})).json()["accepted"] == 1
    docs = (await a.get("/sync/pull?since=0")).json()["docs"]
    assert docs[0]["deleted"] is True and docs[0]["data"] is None
    assert (await a.post("/sync/push", json={"docs": [{"store": "nope", "id": "1", "ts": 1}]})).status_code == 422
    # same id in another user's account is independent
    await b.post("/sync/push", json={"docs": [{**doc, "ts": 10, "data": {"mine": True}}]})
    assert (await b.get("/sync/pull?since=0")).json()["docs"][0]["data"] == {"mine": True}
    assert (await a.get("/sync/pull?since=0")).json()["docs"][0]["deleted"] is True


async def test_sync_paging(make_client):
    a = make_client()
    await signup(a, "p@example.com")
    docs = [{"store": "tasks", "id": f"t{i}", "ts": i + 1, "data": {"title": f"t{i}"}} for i in range(5)]
    await a.post("/sync/push", json={"docs": docs})
    first = (await a.get("/sync/pull?since=0&limit=2")).json()
    assert len(first["docs"]) == 2 and first["more"] is True
    rest = (await a.get(f"/sync/pull?since={first['cursor']}&limit=10")).json()
    assert len(rest["docs"]) == 3 and rest["more"] is False


async def test_teams_and_codes(make_client):
    a, b, c = make_client(), make_client(), make_client()
    ua = await signup(a, "a@example.com", "Asha")
    ub = await signup(b, "b@example.com", "Bala")
    await signup(c, "c@example.com", "Chitra")
    team = (await a.post("/teams", json={"name": "  Project   Group 4 "})).json()
    assert team["name"] == "Project Group 4" and team["role"] == "owner" and team["member_count"] == 1
    # non-members cannot see it, not even know it exists
    assert (await b.get(f"/teams/{team['id']}")).status_code == 404
    assert (await b.post(f"/teams/{team['id']}/invites")).status_code == 404
    code = (await a.post(f"/teams/{team['id']}/invites")).json()["code"]
    assert len(code) == 9 and code[4] == "-"
    # bad code, then good code (lower case, no hyphen is fine)
    assert (await b.post("/teams/join", json={"code": "ZZZZ-ZZZZ"})).status_code == 400
    joined = await b.post("/teams/join", json={"code": code.lower().replace("-", " ")})
    assert joined.status_code == 200 and joined.json()["role"] == "member"
    # single use
    assert (await c.post("/teams/join", json={"code": code})).status_code == 400
    detail = (await b.get(f"/teams/{team['id']}")).json()
    assert [m["name"] for m in detail["members"]] == ["Asha", "Bala"]
    assert "email" not in str(detail)
    # any member can invite
    code2 = (await b.post(f"/teams/{team['id']}/invites")).json()["code"]
    assert (await c.post("/teams/join", json={"code": code2})).status_code == 200
    # member cannot remove others / rename / delete; owner can remove
    assert (await b.delete(f"/teams/{team['id']}/members/{ua['id']}")).status_code == 403
    assert (await b.patch(f"/teams/{team['id']}", json={"name": "x"})).status_code == 403
    assert (await b.delete(f"/teams/{team['id']}")).status_code == 403
    assert (await a.delete(f"/teams/{team['id']}/members/{ub['id']}")).status_code == 200
    assert (await b.get(f"/teams/{team['id']}")).status_code == 404
    # owner cannot leave, member can
    assert (await a.delete(f"/teams/{team['id']}/members/{ua['id']}")).status_code == 400
    mine = (await c.get("/teams")).json()
    assert len(mine) == 1
    assert (await c.delete(f"/teams/{team['id']}/members/{(await c.get('/auth/me')).json()['id']}")).status_code == 200
    assert (await c.get("/teams")).json() == []


async def test_expired_code_and_limits(make_client):
    a, b = make_client(), make_client()
    await signup(a, "a@example.com")
    await signup(b, "b@example.com")
    team = (await a.post("/teams", json={"name": "T"})).json()
    code = (await a.post(f"/teams/{team['id']}/invites")).json()["code"]
    await dbmod.db.invites.update_many({}, {"$set": {"expires_at": security.utcnow() - timedelta(minutes=1)}})
    assert (await b.post("/teams/join", json={"code": code})).status_code == 400
    for i in range(9):
        assert (await a.post("/teams", json={"name": f"T{i}"})).status_code == 200
    assert (await a.post("/teams", json={"name": "too many"})).status_code == 400
    # brute-force guard on joining
    for _ in range(10):
        await b.post("/teams/join", json={"code": "AAAA-AAAA"})
    assert (await b.post("/teams/join", json={"code": "AAAA-AAAA"})).status_code == 429


async def test_ownership_transfer_and_account_delete(make_client):
    a, b = make_client(), make_client()
    ua = await signup(a, "a@example.com", "Asha")
    ub = await signup(b, "b@example.com", "Bala")
    team = (await a.post("/teams", json={"name": "Friensoft"})).json()
    solo = (await a.post("/teams", json={"name": "Solo"})).json()
    code = (await a.post(f"/teams/{team['id']}/invites")).json()["code"]
    await b.post("/teams/join", json={"code": code})
    await a.post("/sync/push", json={"docs": [{"store": "tasks", "id": "1", "ts": 5, "data": {"title": "private"}}]})
    assert (await b.post(f"/teams/{team['id']}/transfer", json={"user_id": ub["id"]})).status_code == 403
    assert (await a.post(f"/teams/{team['id']}/transfer", json={"user_id": ua["id"]})).status_code == 400
    # deleting account: wrong password refused, right password passes ownership on, empty team removed, personal data gone
    assert (await a.post("/auth/delete", json={"password": "wrong wrong"})).status_code == 400
    assert (await a.post("/auth/delete", json={"password": "correct horse"})).status_code == 200
    assert (await a.get("/auth/me")).status_code == 401
    detail = (await b.get(f"/teams/{team['id']}")).json()
    assert detail["role"] == "owner" and [m["name"] for m in detail["members"]] == ["Bala"]
    assert await dbmod.db.teams.find_one({"id": solo["id"]}) is None
    assert await dbmod.db.personal_docs.count_documents({}) == 0
    assert (await b.post(f"/teams/{team['id']}/transfer", json={"user_id": ub["id"]})).status_code == 400
    assert (await b.delete(f"/teams/{team['id']}")).status_code == 200
    assert await dbmod.db.memberships.count_documents({}) == 0
