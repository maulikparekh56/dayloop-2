import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { usePlanner } from "@/context/PlannerContext";
import { formatMonthShort, monthKey, todayIso } from "@/lib/planner";

export default function Year() {
  const { year: paramYear } = useParams();
  const currentYear = new Date().getFullYear();
  const year = Number(paramYear) || currentYear;
  const navigate = useNavigate();
  const { entries } = usePlanner();
  const currentMonth = monthKey(todayIso());
  return <div data-testid="year-view" className="page-wrap"><div className="page-header"><div><p data-testid="year-eyebrow" className="eyebrow">The big picture</p><h1 data-testid="year-title" className="page-title">{year}</h1><p data-testid="year-subtitle" className="page-subtitle">Twelve quiet places to see your year take shape.</p></div><Button data-testid="year-current-button" variant="outline" onClick={() => navigate(`/year/${currentYear}`)}>Current year</Button></div><div data-testid="year-grid" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${`${index + 1}`.padStart(2, "0")}`;
    const savedDays = Object.keys(entries).filter((date) => date.startsWith(month) && (entries[date].items.length > 0 || entries[date].time)).length;
    return <button data-testid={`year-month-card-${index + 1}`} key={month} onClick={() => navigate(`/month/${month}`)} className={`year-month-card ${month === currentMonth ? "year-month-current" : ""}`}><div className="flex items-center justify-between"><span data-testid={`year-month-label-${index + 1}`} className="font-heading text-lg font-semibold">{formatMonthShort(index)}</span><span data-testid={`year-month-count-${index + 1}`} className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{savedDays} days</span></div><div className="mini-calendar" aria-hidden="true">{Array.from({ length: 31 }, (_, day) => <span key={day} className={Object.prototype.hasOwnProperty.call(entries, `${month}-${`${day + 1}`.padStart(2, "0")}`) ? "mini-calendar-dot" : ""} />)}</div>{month === currentMonth && <span data-testid={`year-current-label-${index + 1}`} className="mt-4 inline-flex rounded-full bg-amber-500/15 px-2 py-1 font-mono text-[9px] uppercase tracking-widest text-amber-700">Current month</span>}</button>;
  })}</div></div>;
}