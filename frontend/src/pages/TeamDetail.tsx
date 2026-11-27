import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Copy, Crown, LogOut, MessageCircle, Trash2, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { createInvite, deleteTeam, errorMessage, getTeam, removeMember, renameTeam, transferOwnership, type InviteCode, type TeamDetail as Detail } from "@/lib/teams";

const daysLeft = (iso: string) => Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000));

export default function TeamDetail() {
  const { teamId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [team, setTeam] = useState<Detail | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [invite, setInvite] = useState<InviteCode | null>(null);
  const [copied, setCopied] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");

  const load = useCallback(() => {
    getTeam(teamId).then(setTeam).catch((failure) => { if (failure instanceof ApiError && failure.status === 404) setMissing(true); else setError(errorMessage(failure, "Could not load this team.")); });
  }, [teamId]);
  useEffect(() => { if (user) load(); }, [user, load]);

  if (!user) return <div data-testid="team-view" className="page-wrap"><p className="text-sm text-muted-foreground">Please <Link className="text-primary underline" to={`/login?next=/team/${teamId}`}>sign in</Link> to see this team.</p></div>;
  if (missing) return <div data-testid="team-missing" className="page-wrap"><p className="text-sm text-muted-foreground">This team was not found. You may have been removed from it.</p><Link to="/team" className="text-primary underline">Back to your teams</Link></div>;
  if (!team) return <div className="page-wrap"><p className="text-sm text-muted-foreground">{error || "Loading…"}</p></div>;

  const isOwner = team.role === "owner";
  const act = async (work: () => Promise<unknown>, after?: () => void) => { setError(""); try { await work(); after?.(); } catch (failure) { setError(errorMessage(failure)); } };
  const makeInvite = () => void act(async () => { setInvite(await createInvite(team.id)); setCopied(false); });
  const link = invite ? `${window.location.origin}/team?code=${invite.code}` : "";
  const message = invite ? `Join my team "${team.name}" on Dayloop.\nCode: ${invite.code}\n${link}` : "";
  const copy = async () => { try { await navigator.clipboard.writeText(message); setCopied(true); } catch { setError("Could not copy. Select the code and copy it by hand."); } };

  return <div data-testid="team-detail-view" className="page-wrap">
    <div><Link data-testid="team-back-link" to="/team" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> All teams</Link>
      {renaming ? <form onSubmit={(event) => { event.preventDefault(); void act(() => renameTeam(team.id, draft.trim()), () => { setRenaming(false); load(); }); }} className="flex gap-2"><input data-testid="team-rename-input" autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={60} className="field-input max-w-sm" /><Button type="submit" data-testid="team-rename-save" disabled={!draft.trim()}>Save</Button><Button type="button" variant="outline" onClick={() => setRenaming(false)}>Cancel</Button></form> : <h1 data-testid="team-detail-title" className="page-title">{team.name}</h1>}
      <p className="page-subtitle">{team.member_count} {team.member_count === 1 ? "member" : "members"} · {isOwner ? "You own this team" : "You are a member"}. Everything in this team is visible to all members. Your personal planner is not.</p>
      {isOwner && !renaming && <button data-testid="team-rename-button" onClick={() => { setDraft(team.name); setRenaming(true); }} className="text-action-button mt-2">Rename</button>}</div>
    {error && <p data-testid="team-error" role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
    <section data-testid="team-invite-section" className="settings-section space-y-3"><p className="eyebrow">Invite</p><h2 className="section-title">Add people</h2><p className="section-copy">Create a one-time code and send it to a teammate. It works once and expires in 7 days. Any member can invite.</p><Button data-testid="team-invite-button" onClick={makeInvite}>Create invite code</Button>
      {invite && <div data-testid="team-invite-result" className="rounded-xl border border-border bg-muted/40 p-4"><p data-testid="team-invite-code" className="font-mono text-2xl font-semibold tracking-[0.25em]">{invite.code}</p><p className="mt-1 text-xs text-muted-foreground">One use · expires in {daysLeft(invite.expires_at)} days</p><div className="mt-3 flex flex-wrap gap-2"><Button data-testid="team-invite-copy" variant="outline" size="sm" onClick={() => void copy()}>{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy invite"}</Button><a data-testid="team-invite-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-[0.8rem] font-medium hover:bg-muted"><MessageCircle className="size-3.5" /> Share on WhatsApp</a></div></div>}
    </section>
    <section data-testid="team-members-section" className="settings-section"><p className="eyebrow">People</p><h2 className="section-title">Members</h2><ul className="mt-4 divide-y divide-border">{team.members.map((member) => <li key={member.user_id} data-testid={`member-row-${member.user_id}`} className="flex items-center gap-3 py-3"><span className="grid size-9 place-items-center rounded-full bg-primary/10 font-heading text-sm font-semibold text-primary">{member.name.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><strong data-testid="member-name" className="block truncate text-sm">{member.name}{member.user_id === team.me ? " (you)" : ""}</strong><small className="text-muted-foreground">{member.role === "owner" ? "Owner" : "Member"}</small></span>
      {isOwner && member.user_id !== team.me && <span className="flex gap-1"><button data-testid={`member-owner-${member.user_id}`} aria-label={`Make ${member.name} the owner`} title="Make owner" onClick={() => { if (window.confirm(`Make ${member.name} the owner? You will become a regular member.`)) void act(() => transferOwnership(team.id, member.user_id), load); }} className="icon-button"><Crown className="size-3.5" /></button><button data-testid={`member-remove-${member.user_id}`} aria-label={`Remove ${member.name}`} title="Remove" onClick={() => { if (window.confirm(`Remove ${member.name} from the team?`)) void act(() => removeMember(team.id, member.user_id), load); }} className="icon-button"><UserMinus className="size-3.5" /></button></span>}</li>)}</ul></section>
    <section className="settings-section space-y-3"><p className="eyebrow">Manage</p>{!isOwner && <Button data-testid="team-leave-button" variant="outline" onClick={() => { if (window.confirm(`Leave ${team.name}?`)) void act(() => removeMember(team.id, team.me), () => navigate("/team")); }}><LogOut className="size-4" /> Leave team</Button>}{isOwner && <><p className="section-copy">Owners can’t leave. Make someone else the owner with the crown button, or delete the team.</p><Button data-testid="team-delete-button" variant="destructive" onClick={() => { if (window.confirm(`Delete ${team.name} for everyone? This cannot be undone.`)) void act(() => deleteTeam(team.id), () => navigate("/team")); }}><Trash2 className="size-4" /> Delete team</Button></>}</section>
  </div>;
}
