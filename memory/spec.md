# Daily Planner living spec

## What it does
Daily Planner is an installable, offline-first React PWA. It stores categories, daily entries, preferences, and the local PRO license in IndexedDB on the device. The main flow is Day view for writing/checking items, with Month, Year, Week, Habits, and Settings screens.

## Data model
- `categories`: `{ id, label, order, color }`, seeded with five categories and capped at six
- `entries`: `{ date: YYYY-MM-DD, time, items: [{ categoryId, note, done }] }`
- `settings`: week start, light/dark theme, amber/indigo/forest palette, unlocked flag, and locally generated license key
- `tasks`: `{ id, title, horizon: short|long, dueDate, done, createdAt }`
- `goalSections`: `{ id, kind: short|long, label, order }`; seeded with five Short-Term and three Long-Term sections
- `goalEntries`: `{ id, sectionId, kind, note, createdAt, updatedAt, images[] }`; attached images are compressed data URLs stored in IndexedDB

## Key flows
- New installs seed five categories and Monday week starts.
- Day view autosaves time, notes, and completion state to IndexedDB.
- Month dots and Year mini indicators derive from saved entries.
- Week cells and Habit Tracker are computed from entries.
- Every date, all six daily categories, habit tracking, Light/Dark mode, and all palettes are available without payment or license gating.
- PWA manifest and service worker cache the app shell for offline launch.
- Tasks view captures, filters, completes, and deletes short-term and long-term tasks in IndexedDB.
- Full JSON backup exports categories, entries, tasks, settings, and license state. Import offers Add/Merge or Replace All with schema validation.
- The PWA status surface reports connectivity, offline readiness, install availability, and waiting updates.
- Short-Term Goals and Long-Term Goals are calendar-free workspaces with editable bounded sub-tabs, timestamped editable notes, and up to three locally compressed images per entry.
- Short-Term Goals enforce 5–10 sections; Long-Term Goals enforce 3–5 sections.
- Light/Dark mode and three professional brand palettes are available to all users and apply across the full application.

## Auth and integrations
There is no authentication, payment flow, or backend data service. Legacy `unlocked` and `licenseKey` settings remain in IndexedDB/backups only for backward compatibility and are not used or displayed.
