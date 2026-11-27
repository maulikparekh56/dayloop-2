import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LogOut, Trash2, UserRound } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import SyncBadge from "@/components/SyncBadge";
import { useSync } from "@/context/SyncContext";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/teams";

export default function AccountSection() {
  const { user, sessionExpired, updateName, changePassword, logout, deleteAccount } = useAuth();
  const { message, syncNow } = useSync();
  const [name, setName] = useState(user?.name ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState("");

  const guard = async (work: () => Promise<void>, done: string) => {
    setNote(""); setFailure("");
    try { await work(); setNote(done); } catch (error) { setFailure(errorMessage(error)); }
  };
  const saveName = (event: FormEvent) => { event.preventDefault(); void guard(() => updateName(name.trim()), "Name updated."); };
  const savePassword = (event: FormEvent) => { event.preventDefault(); void guard(async () => { await changePassword(current, next); setCurrent(""); setNext(""); }, "Password changed. Other devices have been signed out."); };

  if (!user) {
    return <section data-testid="account-section" className="settings-section lg:col-span-2"><p className="eyebrow">Account</p><h2 className="section-title">Sync and teams</h2>{sessionExpired && <p data-testid="settings-session-expired" className="mt-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">Your session ended. Sign in again to keep syncing.</p>}<p className="section-copy mt-2">Right now your planner lives only on this device. Create a free account to sync it across devices, back it up, and join teams. Your personal planner stays private.</p><div className="mt-5 flex flex-wrap gap-2"><Link data-testid="account-signup-link" to="/signup" className={buttonVariants({ variant: "default" })}><UserRound className="size-4" /> Create account</Link><Link data-testid="account-login-link" to="/login" className={buttonVariants({ variant: "outline" })}>Sign in</Link></div></section>;
  }

  return <section data-testid="account-section" className="settings-section lg:col-span-2">
    <div className="settings-section-header"><div><p className="eyebrow">Account</p><h2 data-testid="account-email" className="section-title">{user.email}</h2><p className="section-copy mt-1">Your planner syncs to your account. Only you can see it, and never your teams.</p></div><div className="flex flex-col items-end gap-1"><SyncBadge /><button data-testid="sync-now-button" onClick={() => void syncNow()} className="text-action-button">Sync now</button></div></div>
    {message && <p data-testid="sync-message" className="mt-3 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">{message}</p>}
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <form onSubmit={saveName} className="space-y-3"><label htmlFor="account-name" className="field-label">Display name (shown to teammates)</label><input id="account-name" data-testid="account-name-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} className="field-input" /><Button data-testid="account-name-save" type="submit" variant="outline" disabled={!name.trim() || name.trim() === user.name}>Save name</Button></form>
      <form onSubmit={savePassword} className="space-y-3"><label htmlFor="account-current-password" className="field-label">Change password</label><input id="account-current-password" data-testid="account-current-password" type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(event) => setCurrent(event.target.value)} className="field-input" /><input data-testid="account-new-password" type="password" autoComplete="new-password" aria-label="New password" placeholder="New password (8+ characters)" value={next} onChange={(event) => setNext(event.target.value)} className="field-input" /><Button data-testid="account-password-save" type="submit" variant="outline" disabled={!current || next.length < 8}>Change password</Button></form>
    </div>
    {note && <p data-testid="account-note" role="status" className="mt-4 text-sm text-emerald-700 dark:text-emerald-400">{note}</p>}
    {failure && <p data-testid="account-error" role="alert" className="mt-4 text-sm text-destructive">{failure}</p>}
    <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5"><Button data-testid="logout-button" variant="outline" onClick={() => void logout()}><LogOut className="size-4" /> Sign out</Button><Button data-testid="delete-account-button" variant="destructive" onClick={() => setDeleting((open) => !open)}><Trash2 className="size-4" /> Delete account</Button></div>
    {deleting && <div data-testid="delete-account-panel" className="mt-4 space-y-3 rounded-xl border border-destructive/30 p-4"><p className="text-sm text-muted-foreground">This permanently deletes your account and your synced planner. In teams you own, ownership passes to the longest-standing member; teams with nobody else are deleted. This cannot be undone.</p><input data-testid="delete-account-password" type="password" autoComplete="current-password" aria-label="Password to confirm" placeholder="Enter your password to confirm" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} className="field-input max-w-sm" /><Button data-testid="delete-account-confirm" variant="destructive" disabled={!deletePassword} onClick={() => void guard(() => deleteAccount(deletePassword), "")}>Delete my account for good</Button></div>}
  </section>;
}
