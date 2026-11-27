# Changes

## v2 — accounts, private sync, teams
- **Accounts**: email + password (bcrypt), httpOnly session cookie, sign in/out, change password (signs out other devices), delete account. Guest mode still works with no account.
- **Private sync**: the personal planner (entries, tasks, goals, categories, settings) is saved on the device first and synced to the server per account. Last write wins by timestamp. Works offline and catches up when back online. Each account has its own local database; signing out removes it from the device.
- **Teams**: anyone can create teams (max 10 owned, 30 joined), invite with one-time codes (7 days, any member can invite), join with code or shared link `/team?code=XXXX-XXXX`. Owner can rename, remove members, hand over ownership, delete. Members can leave. Members see names only, never emails.
- **Privacy rule**: personal data is only ever returned to its owner (`/api/sync`), and no team endpoint reads it.
- **Layout**: Personal | Team switch; Account section in Settings; sync status badge.
- **Service worker** no longer caches `/api/` responses.
- Tests: `backend/tests/test_accounts_teams.py` (7 tests, in-memory Mongo).
- Not yet built: team goals/tasks/chat, forgot-password by email (needs an email service), push notifications.

## Set up
1. `backend/.env`: set `MONGO_URL`, `DB_NAME`, `JWT_SECRET` (see `backend/.env.example`).
2. `pip install -r backend/requirements.txt`

## v2.1 — Dayloop
- Renamed to **Dayloop** ("Plan your day. Move your team."). New logo (loop + check), favicon, install icons (192/512/maskable), manifest and page title.

## v2.2 – Home page and neutral layouts
- New Home page at `/`: two large buttons, **Personal** and **Team** (Day moved to `/day`). Signed-in users get a greeting, today's progress and team count; guests get a sign-in hint.
- Personal planner is no longer trader-specific. New default focus areas: Top priorities, Work, Health & fitness, Learning, Home & personal.
- Starting layouts: Everyday, Student, Professional, Health & habits, Trader (the original Routine / Professional / Trading / Exercise / Miscellaneous). Chosen on first run in Day, or any time in Settings > Starting layout. Existing notes are kept; only labels change.
- Existing users keep their current categories.
