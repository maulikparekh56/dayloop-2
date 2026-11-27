import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { CHANGE_EVENT, claimGuestData, getGuestSnapshot, hasUserContent } from "@/lib/db";
import { REMOTE_APPLIED_EVENT, lastCursor, pendingChanges, syncNow, type SyncOutcome } from "@/lib/sync";

export type SyncState = "off" | "syncing" | "synced" | "offline" | "error";
interface SyncValue { state: SyncState; lastSyncedAt: number | null; pending: number; message: string; syncNow: () => Promise<void> }

const SyncContext = createContext<SyncValue>({ state: "off", lastSyncedAt: null, pending: 0, message: "", syncNow: async () => undefined });
const GUEST_OFFERED_KEY = "planner-guest-offered";

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, justSignedIn, clearJustSignedIn, markExpired } = useAuth();
  const [state, setState] = useState<SyncState>("off");
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [pending, setPending] = useState(0);
  const [message, setMessage] = useState("");
  const [offer, setOffer] = useState<{ accountIsNew: boolean } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const userId = user?.id ?? null;
  const markExpiredRef = useRef(markExpired);
  markExpiredRef.current = markExpired;

  const run = useCallback(async (): Promise<SyncOutcome | null> => {
    if (!userId) return null;
    setState("syncing");
    const outcome = await syncNow();
    setPending(await pendingChanges());
    if (outcome.kind === "ok") { setState("synced"); setLastSyncedAt(Date.now()); setMessage(""); }
    else if (outcome.kind === "offline") { setState("offline"); setMessage("You are offline. Changes will sync when you are back online."); }
    else if (outcome.kind === "unauthorized") { setState("off"); markExpiredRef.current(); }
    else { setState("error"); setMessage(outcome.message); }
    return outcome;
  }, [userId]);

  // Keep in sync: on start, after edits, when the app comes back to the front, and on reconnect.
  useEffect(() => {
    if (!userId) { setState("off"); setPending(0); return undefined; }
    let timer: number | undefined;
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void run(), 1500); };
    const visible = () => { if (document.visibilityState === "visible") void run(); };
    void run();
    window.addEventListener(CHANGE_EVENT, soon);
    window.addEventListener("online", visible);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    const interval = window.setInterval(visible, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener(CHANGE_EVENT, soon);
      window.removeEventListener("online", visible);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [userId, run]);

  // Right after signing in: bring over any planner the person already kept on this device before having an account.
  useEffect(() => {
    if (!userId || !justSignedIn) return;
    clearJustSignedIn();
    void (async () => {
      await run();
      const accountIsNew = (await lastCursor()) === 0;
      const guest = await getGuestSnapshot().catch(() => null);
      if (!guest || !hasUserContent(guest) || localStorage.getItem(GUEST_OFFERED_KEY) === "1") return;
      if (justSignedIn === "signup") { await claim(accountIsNew); return; }
      setOffer({ accountIsNew });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, justSignedIn]);

  const claim = async (accountIsNew: boolean) => {
    setClaiming(true);
    try {
      await claimGuestData(accountIsNew);
      localStorage.setItem(GUEST_OFFERED_KEY, "1");
      window.dispatchEvent(new Event(REMOTE_APPLIED_EVENT));
      await run();
    } finally { setClaiming(false); setOffer(null); }
  };
  const decline = () => { localStorage.setItem(GUEST_OFFERED_KEY, "1"); setOffer(null); };

  const value = useMemo<SyncValue>(() => ({ state, lastSyncedAt, pending, message, syncNow: async () => { await run(); } }), [state, lastSyncedAt, pending, message, run]);

  return <SyncContext.Provider value={value}>{children}{offer && <div data-testid="guest-data-dialog" role="dialog" aria-modal="true" aria-labelledby="guest-data-title" className="modal-backdrop"><div className="modal-card"><p className="eyebrow">Planner on this device</p><h2 id="guest-data-title" className="mt-2 font-heading text-2xl font-semibold">Add it to your account?</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">This device has notes and tasks you wrote before signing in. We can add them to your account, so they sync everywhere. Nothing you already have in your account is replaced.</p><div className="mt-6 flex justify-end gap-2"><Button data-testid="guest-data-skip-button" variant="outline" onClick={decline} disabled={claiming}>Not now</Button><Button data-testid="guest-data-add-button" onClick={() => void claim(offer.accountIsNew)} disabled={claiming}>{claiming ? "Adding…" : "Add to my account"}</Button></div></div></div>}</SyncContext.Provider>;
}

export const useSync = () => useContext(SyncContext);
