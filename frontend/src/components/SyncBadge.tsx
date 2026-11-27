import { Cloud, CloudOff, LoaderCircle, TriangleAlert } from "lucide-react";
import { useSync } from "@/context/SyncContext";

export const syncLabel = (state: string, pending: number) =>
  state === "syncing" ? "Syncing…" : state === "offline" ? (pending ? `Offline · ${pending} to sync` : "Offline") : state === "error" ? "Sync problem" : pending ? "Saving…" : "Synced";

export default function SyncBadge() {
  const { state, pending } = useSync();
  if (state === "off") return null;
  const Icon = state === "syncing" ? LoaderCircle : state === "offline" ? CloudOff : state === "error" ? TriangleAlert : Cloud;
  return <span data-testid="sync-badge" data-state={state} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className={`size-3.5 ${state === "syncing" ? "animate-spin" : state === "error" ? "text-amber-600" : state === "offline" ? "text-amber-600" : "text-emerald-600"}`} />{syncLabel(state, pending)}</span>;
}
