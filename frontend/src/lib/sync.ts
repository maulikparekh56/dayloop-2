import { ApiError, apiGet, apiPost } from "@/lib/api";
import { applyRemoteDocs, buildPushDocs, clearOutbox, countOutbox, getMeta, getOutbox, setMeta, type RemoteDoc } from "@/lib/db";

export const REMOTE_APPLIED_EVENT = "planner-remote-applied";
export type SyncOutcome = { kind: "ok"; applied: number } | { kind: "offline" } | { kind: "unauthorized" } | { kind: "error"; message: string };

interface PushResponse { accepted: number; rejected: { store: string; id: string; reason: string }[] }
interface PullResponse { docs: RemoteDoc[]; cursor: number; more: boolean }

let running: Promise<SyncOutcome> | null = null;
let again = false;

async function pass(): Promise<SyncOutcome> {
  try {
    let skipped = 0;
    for (;;) { // send what changed on this device
      const items = await getOutbox(100);
      if (!items.length) break;
      const response = await apiPost<PushResponse>("/sync/push", { docs: await buildPushDocs(items) });
      skipped += response.rejected.length;
      await clearOutbox(items);
    }
    let applied = 0;
    let cursor = Number((await getMeta("cursor")) ?? 0);
    for (;;) { // then fetch what changed elsewhere
      const page = await apiGet<PullResponse>(`/sync/pull?since=${cursor}&limit=100`);
      applied += await applyRemoteDocs(page.docs);
      cursor = page.cursor;
      await setMeta("cursor", cursor);
      if (!page.more) break;
    }
    if (applied > 0) window.dispatchEvent(new Event(REMOTE_APPLIED_EVENT));
    if (skipped > 0) return { kind: "error", message: "One item was too large to sync (usually a big image)." };
    return { kind: "ok", applied };
  } catch (error) {
    if (error instanceof ApiError) return error.status === 401 ? { kind: "unauthorized" } : { kind: "error", message: "Sync is having trouble. It will retry." };
    return { kind: "offline" };
  }
}

// One sync at a time; a request that arrives mid-sync queues exactly one more pass.
export function syncNow(): Promise<SyncOutcome> {
  if (running) { again = true; return running; }
  running = (async () => {
    let outcome = await pass();
    while (again && outcome.kind === "ok") { again = false; outcome = await pass(); }
    again = false;
    return outcome;
  })().finally(() => { running = null; });
  return running;
}

export const pendingChanges = () => countOutbox();
export const lastCursor = async () => Number((await getMeta("cursor")) ?? 0);
