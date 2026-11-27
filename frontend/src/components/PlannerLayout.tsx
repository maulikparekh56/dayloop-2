import { NavLink, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { CalendarDays, CheckSquare2, ClipboardList, Cog, Grid2X2, ListChecks, Moon, Sprout, Sun, Target, Telescope, UserRound, Users, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlanner } from "@/context/PlannerContext";
import Logo from "@/components/Logo";
import PwaStatus from "@/components/PwaStatus";
import SyncBadge from "@/components/SyncBadge";
import { useAuth } from "@/lib/auth";

const navItems = [
  { to: "/day", label: "Day", icon: ClipboardList, testId: "nav-day-view-link" },
  { to: "/tasks", label: "Tasks", icon: Target, testId: "nav-tasks-view-link" },
  { to: "/goals/short-term", label: "Short-Term Goals", icon: Sprout, testId: "nav-short-term-goals-link" },
  { to: "/goals/long-term", label: "Long-Term Goals", icon: Telescope, testId: "nav-long-term-goals-link" },
  { to: "/month", label: "Month", icon: CalendarDays, testId: "nav-month-view-link" },
  { to: "/year", label: "Year", icon: Grid2X2, testId: "nav-year-view-link" },
  { to: "/week", label: "Week", icon: ListChecks, testId: "nav-week-view-link" },
  { to: "/habits", label: "Habits", icon: CheckSquare2, testId: "nav-habit-tracker-link" },
  { to: "/settings", label: "Settings", icon: Cog, testId: "nav-settings-link" },
];

const teamNavItems = [
  { to: "/team", label: "Teams", icon: Users, testId: "nav-teams-link" },
  { to: "/settings", label: "Account", icon: UserRound, testId: "nav-account-link" },
];

function BranchSwitch({ inTeam, mobile }: { inTeam: boolean; mobile?: boolean }) {
  const base = "flex-1 rounded-lg px-3 py-1.5 text-center text-xs font-medium transition-colors";
  const on = "bg-primary text-primary-foreground shadow-sm";
  const off = "text-muted-foreground hover:text-foreground";
  const prefix = mobile ? "mobile-" : "";
  return <div data-testid={`${prefix}branch-switch`} role="group" aria-label="Personal or Team" className="flex rounded-xl border border-border bg-muted/50 p-1"><NavLink to="/day" data-testid={`${prefix}branch-personal`} aria-current={!inTeam ? "page" : undefined} className={`${base} ${!inTeam ? on : off}`}>Personal</NavLink><NavLink to="/team" data-testid={`${prefix}branch-team`} aria-current={inTeam ? "page" : undefined} className={`${base} ${inTeam ? on : off}`}>Team</NavLink></div>;
}

export default function PlannerLayout({ children }: { children: ReactNode }) {
  const { settings, setTheme } = usePlanner();
  const location = useLocation();
  const { user } = useAuth();
  const inTeam = location.pathname.startsWith("/team");
  if (location.pathname === "/") return <div className="min-h-svh bg-background text-foreground">{children}</div>;
  const items = inTeam ? teamNavItems : navItems;
  const toggleTheme = () => setTheme(settings.theme === "dark" ? "light" : "dark");

  return (
    <div className="min-h-svh bg-background text-foreground">
      <aside data-testid="desktop-sidebar" className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r border-border bg-card/90 px-5 py-6 backdrop-blur-xl lg:flex">
        <div className="mb-7 flex items-center gap-3"><Logo className="size-9 shrink-0" /><div><p data-testid="brand-name" className="font-heading text-lg font-semibold tracking-tight">Dayloop</p><p data-testid="brand-subtitle" className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">Plan your day. Move your team.</p></div></div>
        <div className="mb-5"><BranchSwitch inTeam={inTeam} /></div><p data-testid="sidebar-section-label" className="mb-3 px-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{inTeam ? "Team" : "Personal"}</p>
        <nav data-testid="desktop-navigation" className="space-y-1">{items.map(({ to, label, icon: Icon, testId }) => <NavLink key={to} to={to} data-testid={testId} end={to === "/day"} className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><Icon className="size-4" /><span>{label}</span></NavLink>)}</nav>
        <div className="mt-auto space-y-4"><div data-testid="offline-status" className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{user ? <SyncBadge /> : <><Wifi className="size-3.5 text-emerald-600" /> Stored on this device</>}</div><p data-testid="sidebar-tip" className="px-1 text-xs leading-5 text-muted-foreground">A quiet place to turn plans into done.</p></div>
      </aside>
      <header data-testid="mobile-header" className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-background/85 px-4 py-3 backdrop-blur-xl lg:hidden"><div className="flex items-center gap-2"><Logo className="size-8 shrink-0" /><span data-testid="mobile-brand-name" className="hidden font-heading font-semibold min-[420px]:inline">Dayloop</span></div><div className="w-40"><BranchSwitch inTeam={inTeam} mobile /></div></header>
      <main className="pb-24 lg:ml-64 lg:pb-8"><div className="mx-auto max-w-7xl px-4 pt-4 sm:px-8 lg:pt-6"><PwaStatus /></div>{children}</main>
      <nav data-testid="mobile-navigation" className="fixed inset-x-3 bottom-3 z-40 flex gap-1 overflow-x-auto rounded-2xl border border-border bg-card/95 p-2 shadow-xl backdrop-blur-xl lg:hidden">{items.map(({ to, label, icon: Icon, testId }) => <NavLink key={to} to={to} data-testid={`mobile-${testId}`} end={to === "/day"} className={({ isActive }) => `flex min-w-16 shrink-0 flex-col items-center gap-1 rounded-xl px-2 py-2 text-[9px] ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}><Icon className="size-4" /><span className="max-w-16 truncate">{label}</span></NavLink>)}</nav>
      <Button data-testid="theme-toggle-button" variant="outline" size="icon-sm" onClick={toggleTheme} className="fixed bottom-5 right-5 z-30 hidden shadow-lg lg:flex">{settings.theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
    </div>
  );
}
