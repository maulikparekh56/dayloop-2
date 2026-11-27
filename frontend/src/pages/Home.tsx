import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, NotebookPen, Users } from "lucide-react";
import Logo from "@/components/Logo";
import SyncBadge from "@/components/SyncBadge";
import { usePlanner } from "@/context/PlannerContext";
import { useAuth } from "@/lib/auth";
import { todayIso } from "@/lib/planner";
import { listTeams } from "@/lib/teams";

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

export default function Home() {
  const { user } = useAuth();
  const { categories, entryFor, ready } = usePlanner();
  const [teamCount, setTeamCount] = useState<number | null>(null);
  useEffect(() => {
    if (!user) { setTeamCount(null); return; }
    listTeams().then((teams) => setTeamCount(teams.length)).catch(() => setTeamCount(null));
  }, [user]);

  const entry = entryFor(todayIso());
  const total = categories.slice(0, 6).length;
  const done = categories.slice(0, 6).filter((category) => entry.items.find((item) => item.categoryId === category.id)?.done).length;
  const personalLine = !ready ? "Opening your plan…" : done > 0 ? `${done} of ${total} done today` : "Plan today, one small note at a time";
  const teamLine = !user ? "Sign in to create or join a team" : teamCount === null ? "Work together on shared goals" : teamCount === 0 ? "Create a team or join with a code" : `${teamCount} ${teamCount === 1 ? "team" : "teams"}`;
  const firstName = user?.name.split(" ")[0];

  return <div data-testid="home-view" className="relative mx-auto flex min-h-svh max-w-4xl flex-col px-5 pb-10 pt-10 sm:px-8 sm:pt-16">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 opacity-70" style={{ background: "radial-gradient(60% 100% at 50% 0%, color-mix(in srgb, var(--primary) 22%, transparent), transparent)" }} />
    <header className="flex flex-col items-center text-center">
      <Logo className="size-16 drop-shadow-sm" />
      <h1 data-testid="home-title" className="mt-4 font-heading text-4xl font-semibold tracking-tight sm:text-5xl">Dayloop</h1>
      <p data-testid="home-tagline" className="mt-2 text-base text-muted-foreground sm:text-lg">Plan your day. Move your team.</p>
      {firstName && <p data-testid="home-greeting" className="mt-6 font-heading text-xl">{greeting()}, {firstName}</p>}
    </header>
    <main className="mt-10 grid flex-1 content-start gap-4 sm:mt-14 sm:grid-cols-2 sm:gap-6">
      <Link data-testid="home-personal-button" to="/day" className="group relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg sm:p-8">
        <div aria-hidden="true" className="absolute -right-10 -top-10 size-40 rounded-full bg-primary/10 transition-transform duration-500 group-hover:scale-125" />
        <span className="relative grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><NotebookPen className="size-7" /></span>
        <h2 className="relative mt-6 font-heading text-3xl font-semibold">Personal</h2>
        <p className="relative mt-1 text-sm text-muted-foreground">Your private day, tasks, habits and goals. Only you can see them.</p>
        <p data-testid="home-personal-status" className="relative mt-5 flex items-center justify-between text-sm font-medium text-primary">{personalLine}<ArrowRight className="size-5 transition-transform group-hover:translate-x-1" /></p>
      </Link>
      <Link data-testid="home-team-button" to="/team" className="group relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg sm:p-8">
        <div aria-hidden="true" className="absolute -right-10 -top-10 size-40 rounded-full bg-primary/10 transition-transform duration-500 group-hover:scale-125" />
        <span className="relative grid size-14 place-items-center rounded-2xl border border-primary/30 bg-primary/10 text-primary"><Users className="size-7" /></span>
        <h2 className="relative mt-6 font-heading text-3xl font-semibold">Team</h2>
        <p className="relative mt-1 text-sm text-muted-foreground">Group projects, classes and colleagues. Invite people with a code.</p>
        <p data-testid="home-team-status" className="relative mt-5 flex items-center justify-between text-sm font-medium text-primary">{teamLine}<ArrowRight className="size-5 transition-transform group-hover:translate-x-1" /></p>
      </Link>
    </main>
    <footer className="mt-8 flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
      {user ? <SyncBadge /> : <p data-testid="home-guest-note">Your planner is saved on this device. <Link data-testid="home-signin-link" to="/login" className="font-medium text-primary underline-offset-4 hover:underline">Sign in</Link> to sync and join teams.</p>}
      <Link data-testid="home-settings-link" to="/settings" className="text-xs underline-offset-4 hover:underline">{user ? "Account and settings" : "Settings"}</Link>
    </footer>
  </div>;
}
