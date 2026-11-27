import { DEFAULT_CATEGORIES, DEFAULT_GOAL_SECTIONS, DEFAULT_SETTINGS, type Category, type Entry, type GoalEntry, type GoalSection, type PlannerSettings, type PlannerSnapshot, type PlannerTask } from "@/lib/planner";

const GUEST_DB = "DailyPlannerDB";
const DB_VERSION = 4;
let dbName = GUEST_DB;

// Each signed-in account gets its own local database, so two people sharing a device never see each other's planner.
export const setDbOwner = (ownerId: string | null) => {
  dbName = ownerId ? `${GUEST_DB}_${ownerId}` : GUEST_DB;
};
export const currentDbName = () => dbName;
export const CHANGE_EVENT = "planner-local-change";

export type SyncStore = "categories" | "entries" | "settings" | "tasks" | "goalSections" | "goalEntries";
export const SYNC_STORES: SyncStore[] = ["categories", "entries", "settings", "tasks", "goalSections", "goalEntries"];
export interface OutboxItem { key: string; store: SyncStore; id: string; op: "put" | "del"; ts: number }
const ALL = [...SYNC_STORES, "outbox"] as string[];

// Records every local change so it can be sent to the server later (offline-first). Last write wins by timestamp.
const track = (transaction: IDBTransaction, store: SyncStore, id: string, op: "put" | "del") => {
  transaction.objectStore("outbox").put({ key: `${store}:${id}`, store, id, op, ts: Date.now() } satisfies OutboxItem);
};
const notifyChange = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT)); };

type SettingRecord = { key: keyof PlannerSettings; value: PlannerSettings[keyof PlannerSettings] };

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const transactionDone = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

export const openPlannerDb = (name: string = dbName) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("categories")) {
        const categories = database.createObjectStore("categories", { keyPath: "id" });
        DEFAULT_CATEGORIES.forEach((category) => categories.add(category));
      }
      if (!database.objectStoreNames.contains("entries")) database.createObjectStore("entries", { keyPath: "date" });
      if (!database.objectStoreNames.contains("settings")) {
        const settings = database.createObjectStore("settings", { keyPath: "key" });
        Object.entries(DEFAULT_SETTINGS).forEach(([key, value]) => settings.add({ key, value }));
      }
      if (!database.objectStoreNames.contains("tasks")) database.createObjectStore("tasks", { keyPath: "id" });
      if (!database.objectStoreNames.contains("goalSections")) {
        const goalSections = database.createObjectStore("goalSections", { keyPath: "id" });
        DEFAULT_GOAL_SECTIONS.forEach((section) => goalSections.add(section));
      }
      if (!database.objectStoreNames.contains("goalEntries")) database.createObjectStore("goalEntries", { keyPath: "id" });
      if (!database.objectStoreNames.contains("outbox")) database.createObjectStore("outbox", { keyPath: "key" });
      if (!database.objectStoreNames.contains("meta")) database.createObjectStore("meta", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withDb = async <T>(work: (database: IDBDatabase) => Promise<T>, name: string = dbName) => {
  const database = await openPlannerDb(name);
  try {
    return await work(database);
  } finally {
    database.close();
  }
};

const readSnapshot = (database: IDBDatabase) => (async () => {
    const transaction = database.transaction(["categories", "entries", "settings", "tasks", "goalSections", "goalEntries"], "readonly");
    const categories = await requestToPromise<Category[]>(transaction.objectStore("categories").getAll());
    const entries = await requestToPromise<Entry[]>(transaction.objectStore("entries").getAll());
    const settingRecords = await requestToPromise<SettingRecord[]>(transaction.objectStore("settings").getAll());
    const tasks = await requestToPromise<PlannerTask[]>(transaction.objectStore("tasks").getAll());
    const goalSections = await requestToPromise<GoalSection[]>(transaction.objectStore("goalSections").getAll());
    const goalEntries = await requestToPromise<GoalEntry[]>(transaction.objectStore("goalEntries").getAll());
    await transactionDone(transaction);
    const settings = { ...DEFAULT_SETTINGS };
    settingRecords.forEach((record) => {
      settings[record.key] = record.value as never;
    });
    return { categories: categories.sort((a, b) => a.order - b.order), entries, settings, tasks, goalSections, goalEntries } as PlannerSnapshot;
  })();

export const getPlannerSnapshot = () => withDb(readSnapshot);
// The pre-account planner kept on this device, read without switching which database the app uses.
export const getGuestSnapshot = () => withDb(readSnapshot, GUEST_DB);

const tracked = async (database: IDBDatabase, stores: SyncStore[], work: (transaction: IDBTransaction) => void | Promise<void>) => {
  const transaction = database.transaction([...stores, "outbox"], "readwrite");
  await work(transaction);
  await transactionDone(transaction);
  notifyChange();
};

export const putEntry = (entry: Entry) =>
  withDb((database) => tracked(database, ["entries"], (transaction) => { transaction.objectStore("entries").put(entry); track(transaction, "entries", entry.date, "put"); }));

export const putCategory = (category: Category) =>
  withDb((database) => tracked(database, ["categories"], (transaction) => { transaction.objectStore("categories").put(category); track(transaction, "categories", category.id, "put"); }));

export const putSetting = <K extends keyof PlannerSettings>(key: K, value: PlannerSettings[K]) =>
  withDb((database) => tracked(database, ["settings"], (transaction) => { transaction.objectStore("settings").put({ key, value }); track(transaction, "settings", key, "put"); }));

export const putTask = (task: PlannerTask) =>
  withDb((database) => tracked(database, ["tasks"], (transaction) => { transaction.objectStore("tasks").put(task); track(transaction, "tasks", task.id, "put"); }));

export const deleteTask = (id: string) =>
  withDb((database) => tracked(database, ["tasks"], (transaction) => { transaction.objectStore("tasks").delete(id); track(transaction, "tasks", id, "del"); }));

export const putGoalSection = (section: GoalSection) =>
  withDb((database) => tracked(database, ["goalSections"], (transaction) => { transaction.objectStore("goalSections").put(section); track(transaction, "goalSections", section.id, "put"); }));

export const deleteGoalSection = (id: string) =>
  withDb((database) => tracked(database, ["goalSections", "goalEntries"], async (transaction) => {
    transaction.objectStore("goalSections").delete(id);
    track(transaction, "goalSections", id, "del");
    const entries = await requestToPromise<GoalEntry[]>(transaction.objectStore("goalEntries").getAll());
    entries.filter((entry) => entry.sectionId === id).forEach((entry) => { transaction.objectStore("goalEntries").delete(entry.id); track(transaction, "goalEntries", entry.id, "del"); });
  }));

export const putGoalEntry = (entry: GoalEntry) =>
  withDb((database) => tracked(database, ["goalEntries"], (transaction) => { transaction.objectStore("goalEntries").put(entry); track(transaction, "goalEntries", entry.id, "put"); }));

export const deleteGoalEntry = (id: string) =>
  withDb((database) => tracked(database, ["goalEntries"], (transaction) => { transaction.objectStore("goalEntries").delete(id); track(transaction, "goalEntries", id, "del"); }));

const keyOf = (store: SyncStore, record: Record<string, unknown>) => String(store === "entries" ? record.date : store === "settings" ? record.key : record.id);

// Replace the whole local planner with `next` (null = factory defaults), telling the server about every change.
const replaceAll = (next: PlannerSnapshot | null) =>
  withDb((database) => tracked(database, SYNC_STORES, async (transaction) => {
    const incoming: Record<SyncStore, Record<string, unknown>[]> = next
      ? { categories: next.categories as never, entries: next.entries as never, settings: Object.entries(next.settings).map(([key, value]) => ({ key, value })), tasks: next.tasks as never, goalSections: next.goalSections as never, goalEntries: next.goalEntries as never }
      : { categories: DEFAULT_CATEGORIES as never, entries: [], settings: Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value })), tasks: [], goalSections: DEFAULT_GOAL_SECTIONS as never, goalEntries: [] };
    for (const store of SYNC_STORES) {
      const objectStore = transaction.objectStore(store);
      const existing = await requestToPromise<IDBValidKey[]>(objectStore.getAllKeys());
      const keep = new Set(incoming[store].map((record) => keyOf(store, record)));
      existing.filter((key) => !keep.has(String(key))).forEach((key) => track(transaction, store, String(key), "del"));
      objectStore.clear();
      incoming[store].forEach((record) => { objectStore.put(record); track(transaction, store, keyOf(store, record), "put"); });
    }
  }));

export const deletePlannerData = () => replaceAll(null);

export const replacePlannerSnapshot = (snapshot: PlannerSnapshot) => replaceAll(snapshot);

// ---------- sync support ----------

export const getOutbox = (limit: number) =>
  withDb(async (database) => {
    const items = await requestToPromise<OutboxItem[]>(database.transaction("outbox", "readonly").objectStore("outbox").getAll());
    return items.sort((a, b) => a.ts - b.ts).slice(0, limit);
  });

export const countOutbox = () => withDb((database) => requestToPromise<number>(database.transaction("outbox", "readonly").objectStore("outbox").count()));

export interface PushDoc { store: SyncStore; id: string; ts: number; deleted: boolean; data: Record<string, unknown> | null }

// Turns outbox entries into documents carrying the CURRENT local record, so several quick edits are sent once.
export const buildPushDocs = (items: OutboxItem[]) =>
  withDb(async (database) => {
    const transaction = database.transaction(SYNC_STORES, "readonly");
    const docs: PushDoc[] = [];
    for (const item of items) {
      const record = item.op === "put" ? await requestToPromise<Record<string, unknown> | undefined>(transaction.objectStore(item.store).get(item.id)) : undefined;
      docs.push({ store: item.store, id: item.id, ts: item.ts, deleted: !record, data: record ?? null });
    }
    return docs;
  });

// Forget outbox entries that were sent, unless the record changed again while the request was in flight.
export const clearOutbox = (items: OutboxItem[]) =>
  withDb(async (database) => {
    const transaction = database.transaction("outbox", "readwrite");
    const store = transaction.objectStore("outbox");
    for (const item of items) {
      const current = await requestToPromise<OutboxItem | undefined>(store.get(item.key));
      if (current && current.ts === item.ts) store.delete(item.key);
    }
    await transactionDone(transaction);
  });

export interface RemoteDoc { store: SyncStore; id: string; ts: number; deleted: boolean; data: Record<string, unknown> | null; seq: number }

// Apply changes from the server. A newer local edit that has not been sent yet always wins.
export const applyRemoteDocs = (docs: RemoteDoc[]) =>
  withDb(async (database) => {
    const transaction = database.transaction(ALL, "readwrite");
    const outbox = transaction.objectStore("outbox");
    let applied = 0;
    for (const doc of docs) {
      if (!SYNC_STORES.includes(doc.store)) continue;
      const pending = await requestToPromise<OutboxItem | undefined>(outbox.get(`${doc.store}:${doc.id}`));
      if (pending && pending.ts >= doc.ts) continue;
      const store = transaction.objectStore(doc.store);
      const existing = await requestToPromise<unknown>(store.get(doc.id));
      if (doc.deleted || !doc.data) {
        if (existing === undefined) continue;
        store.delete(doc.id);
      } else {
        if (existing !== undefined && JSON.stringify(existing) === JSON.stringify(doc.data)) continue; // our own change coming back
        store.put(doc.data);
      }
      applied += 1;
    }
    await transactionDone(transaction);
    return applied;
  });

export const getMeta = (key: string) =>
  withDb(async (database) => (await requestToPromise<{ key: string; value: unknown } | undefined>(database.transaction("meta", "readonly").objectStore("meta").get(key)))?.value);

export const setMeta = (key: string, value: unknown) =>
  withDb(async (database) => {
    const transaction = database.transaction("meta", "readwrite");
    transaction.objectStore("meta").put({ key, value });
    await transactionDone(transaction);
  });

// Does this device's (guest) planner hold anything the person wrote?
export const hasUserContent = (snapshot: PlannerSnapshot) => snapshot.entries.some((entry) => entry.items.some((item) => item.note || item.done)) || snapshot.tasks.length > 0 || snapshot.goalEntries.length > 0;

export const deleteLocalDatabase = (name: string) =>
  new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });

// Copy the guest planner into the signed-in account's database, adding only what the account does not already have.
export const claimGuestData = async (accountIsNew: boolean) => {
  const guest = await getGuestSnapshot();
  const mine = await getPlannerSnapshot();
  const have = {
    entries: new Set(mine.entries.map((entry) => entry.date)),
    tasks: new Set(mine.tasks.map((task) => task.id)),
    goalEntries: new Set(mine.goalEntries.map((entry) => entry.id)),
  };
  const merged: PlannerSnapshot = {
    categories: accountIsNew ? guest.categories : mine.categories,
    settings: accountIsNew ? guest.settings : mine.settings,
    goalSections: accountIsNew ? guest.goalSections : mine.goalSections,
    entries: [...mine.entries, ...guest.entries.filter((entry) => !have.entries.has(entry.date))],
    tasks: [...mine.tasks, ...guest.tasks.filter((task) => !have.tasks.has(task.id))],
    goalEntries: [...mine.goalEntries, ...guest.goalEntries.filter((entry) => !have.goalEntries.has(entry.id))],
  };
  await replaceAll(merged);
  await deleteLocalDatabase(GUEST_DB);
};
