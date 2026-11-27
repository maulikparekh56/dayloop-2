import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlanner } from "@/context/PlannerContext";
import { addDays, formatMonth, isValidMonth, monthDays, monthKey, todayIso } from "@/lib/planner";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Month() {
  const { yearMonth } = useParams();
  const currentMonth = monthKey(todayIso());
  const month = isValidMonth(yearMonth) ? yearMonth! : currentMonth;
  const navigate = useNavigate();
  const { settings, entries } = usePlanner();
  const cells = monthDays(month, settings.weekStart);
  const previousMonth = addDays(`${month}-01`, -1).slice(0, 7);
  const nextMonth = addDays(`${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()}`, 1).slice(0, 7);

  return <div data-testid="month-view" className="page-wrap"><div className="page-header"><div><p data-testid="month-eyebrow" className="eyebrow">Monthly rhythm</p><h1 data-testid="month-title" className="page-title">{formatMonth(month)}</h1><p data-testid="month-subtitle" className="page-subtitle">A bird’s-eye view of the days you’ve touched.</p></div><div className="flex items-center gap-2"><Button data-testid="month-prev-button" variant="outline" size="icon" onClick={() => navigate(`/month/${previousMonth}`)}><ArrowLeft /></Button><Button data-testid="month-today-button" variant="outline" onClick={() => navigate(`/month/${currentMonth}`)}>Today</Button><Button data-testid="month-next-button" variant="outline" size="icon" onClick={() => navigate(`/month/${nextMonth}`)}><ArrowRight /></Button></div></div><section data-testid="calendar-card" className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-5"><div data-testid="calendar-weekdays" className="calendar-grid mb-2">{weekdays.map((day) => <div data-testid={`calendar-weekday-${day.toLowerCase()}`} key={day} className="calendar-weekday">{settings.weekStart === "monday" ? day : weekdays[(weekdays.indexOf(day) + 1) % 7]}</div>)}</div><div data-testid="calendar-grid" className="calendar-grid">{cells.map((day) => {
    const inMonth = day.slice(0, 7) === month;
    const entry = entries[day];
    const relevantItems = entry?.items.filter((item) => item.note || item.done) ?? [];
    const hasEntry = Boolean(relevantItems.length || entry?.time);
    const allDone = relevantItems.length > 0 && relevantItems.every((item) => item.done);
    return <button data-testid={`calendar-day-${day}`} key={day} disabled={!inMonth} onClick={() => navigate(`/day/${day}`)} className={`calendar-day ${!inMonth ? "calendar-day-muted" : ""} ${day === todayIso() ? "calendar-day-today" : ""}`}><span>{Number(day.slice(-2))}</span>{hasEntry && <Circle data-testid={`calendar-entry-dot-${day}`} className={`mt-2 size-2.5 fill-current ${allDone ? "text-emerald-500" : "text-amber-500"}`} />}{day === todayIso() && <span data-testid={`calendar-today-label-${day}`} className="calendar-today-mark">TODAY</span>}</button>;
  })}</div><div data-testid="calendar-legend" className="mt-5 flex flex-wrap gap-4 border-t border-border pt-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><Circle className="size-2.5 fill-amber-500 text-amber-500" /> Notes saved</span><span className="flex items-center gap-2"><Circle className="size-2.5 fill-emerald-500 text-emerald-500" /> Everything done</span></div></section></div>;
}