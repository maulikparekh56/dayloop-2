import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight, KeyRound, Plus, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { createTeam, errorMessage, joinTeam, listTeams, type TeamSummary } from "@/lib/teams";

const PENDING_CODE_KEY = "planner-pending-code";

export default function Team() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [teams, setTeams] = useState<TeamSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [createError, setCreateError] = useState("");
  const [joinError, setJoinError] = useState("");
  const [busy, setBusy] = useState(false);

  // A shared link looks like /team?code=ABCD-EFGH. Keep the code through sign-in, then put it in the box.
  useEffect(() => {
    const fromLink = params.get("code");
    if (fromLink) { try { sessionStorage.setItem(PENDING_CODE_KEY, fromLink); } catch { /* ignore */ } if (user) setParams({}, { replace: true }); }
    if (user) { try { const saved = sessionStorage.getItem(PENDING_CODE_KEY); if (saved) { setCode(saved); sessionStorage.removeItem(PENDING_CODE_KEY); } } catch { /* ignore */ } }
  }, [params, setParams, user]);

  useEffect(() => {
    if (!user) return;
    listTeams().then(setTeams).catch((error) => { setLoadError(errorMessage(error, "Could not load your teams.")); setTeams([]); });
  }, [user]);

  if (!user) {
    return <div data-testid="team-view" className="page-wrap max-w-xl"><div><p className="eyebrow">Team</p><h1 className="page-title">Work together</h1><p className="page-subtitle">Create a team for a project, a class or your office, and invite people with a code. Everyone in a team sees the team’s work. Your personal planner always stays private.</p></div><div data-testid="team-signin-prompt" className="settings-section space-y-4"><p className="text-sm text-muted-foreground">Sign in or create a free account to use teams.</p><div className="flex flex-wrap gap-2"><Link data-testid="team-signup-link" to="/signup?next=/team" className={buttonVariants({ variant: "default" })}>Create account</Link><Link data-testid="team-login-link" to="/login?next=/team" className={buttonVariants({ variant: "outline" })}>Sign in</Link></div></div></div>;
  }

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError(""); setBusy(true);
    try { const team = await createTeam(name.trim()); navigate(`/team/${team.id}`); } catch (error) { setCreateError(errorMessage(error)); setBusy(false); }
  };
  const join = async (event: FormEvent) => {
    event.preventDefault();
    setJoinError(""); setBusy(true);
    try { const team = await joinTeam(code.trim()); navigate(`/team/${team.id}`); } catch (error) { setJoinError(errorMessage(error)); setBusy(false); }
  };

  return <div data-testid="team-view" className="page-wrap"><div className="page-header"><div><p className="eyebrow">Team</p><h1 data-testid="team-title" className="page-title">Your teams</h1><p className="page-subtitle">Everyone in a team sees the team’s work. Your personal planner is never shared.</p></div></div>
    {loadError && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{loadError}</p>}
    <section data-testid="team-list" className="grid gap-3 sm:grid-cols-2">{teams === null ? <p className="text-sm text-muted-foreground">Loading…</p> : teams.length === 0 ? <p data-testid="team-empty" className="settings-section text-sm text-muted-foreground sm:col-span-2">You are not in a team yet. Create one below, or join with a code from a teammate.</p> : teams.map((team) => <Link key={team.id} data-testid={`team-card-${team.id}`} to={`/team/${team.id}`} className="settings-section flex items-center gap-3 transition-colors hover:bg-muted/40"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Users className="size-5" /></span><span className="min-w-0 flex-1"><strong data-testid="team-card-name" className="block truncate font-heading">{team.name}</strong><small className="text-muted-foreground">{team.member_count} {team.member_count === 1 ? "member" : "members"} · {team.role === "owner" ? "You own this team" : "Member"}</small></span><ChevronRight className="size-4 text-muted-foreground" /></Link>)}</section>
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={create} className="settings-section space-y-3"><p className="eyebrow">New</p><h2 className="section-title">Create a team</h2><label htmlFor="team-name" className="field-label">Team name</label><input id="team-name" data-testid="team-name-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="e.g. Project Group 4" className="field-input" />{createError && <p data-testid="team-create-error" role="alert" className="text-sm text-destructive">{createError}</p>}<Button data-testid="team-create-button" type="submit" disabled={busy || !name.trim()}><Plus className="size-4" /> Create team</Button></form>
      <form onSubmit={join} className="settings-section space-y-3"><p className="eyebrow">Have a code?</p><h2 className="section-title">Join a team</h2><label htmlFor="team-code" className="field-label">Invite code</label><input id="team-code" data-testid="team-code-input" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={24} autoCapitalize="characters" autoComplete="off" placeholder="ABCD-EFGH" className="field-input font-mono tracking-widest" />{joinError && <p data-testid="team-join-error" role="alert" className="text-sm text-destructive">{joinError}</p>}<Button data-testid="team-join-button" type="submit" variant="outline" disabled={busy || code.trim().length < 4}><KeyRound className="size-4" /> Join team</Button></form>
    </div></div>;
}
