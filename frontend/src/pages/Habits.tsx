import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlanner } from "@/context/PlannerContext";
import { addDays, daysInMonth, formatMonth, isValidMonth, monthKey, todayIso } from "@/lib/planner";

export default function Habits() {
  const { yearMonth } = useParams();
  const currentMonth = monthKey(todayIso());
  const month = isValidMonth(yearMonth) ? yearMonth! : currentMonth;
  const navigate = useNavigate();
  const { categories, entryFor } = usePlanner();
  const days = daysInMonth(month);
  const activeCategories = categories.slice(0, 6);
  const previous = addDays(`${month}-01`, -1).slice(0, 7);
  const next = addDays(`${month}-${days}`, 1).slice(0, 7);
  return <div data-testid="habit-tracker-view" className="page-wrap"><div className="page-header"><div><p data-testid="habits-eyebrow" className="eyebrow">Consistency, made visible</p><h1 data-testid="habits-title" className="page-title">Habit tracker</h1><p data-testid="habits-subtitle" className="page-subtitle">A computed view of the checkboxes you actually marked done.</p></div><div className="flex items-center gap-2"><Button data-testid="habits-prev-button" variant="outline" size="icon" onClick={() => navigate(`/habits/${previous}`)}><ArrowLeft /></Button><Button data-testid="habits-today-button" variant="outline" onClick={() => navigate(`/habits/${currentMonth}`)}>Today</Button><Button data-testid="habits-next-button" variant="outline" size="icon" onClick={() => navigate(`/habits/${next}`)}><ArrowRight /></Button></div></div><section data-testid="habit-grid-card" className="rounded-2xl border border-border bg-card p-4 shadow-sm"><div data-testid="habit-month-label" className="mb-5 flex items-center justify-between"><div><p className="eyebrow">Selected month</p><h2 className="mt-1 font-heading text-xl font-semibold">{formatMonth(month)}</h2></div><div data-testid="habit-legend" className="flex items-center gap-2 text-xs text-muted-foreground"><span className="habit-cell habit-cell-filled"><Check className="size-3" /></span> Done</div></div><div className="overflow-x-auto"><div data-testid="habit-grid" className="habit-grid" style={{ gridTemplateColumns: `minmax(150px, 1.3fr) repeat(${days}, minmax(28px, 1fr))` }}><div data-testid="habit-category-header" className="habit-label">Category</div>{Array.from({ length: days }, (_, index) => <div data-testid={`habit-day-header-${index + 1}`} key={index} className="habit-day-number">{index + 1}</div>)}{activeCategories.map((category) => <div data-testid={`habit-row-${category.id}`} key={category.id} className="contents"><div className="habit-label"><span className="category-color mr-2 inline-block align-middle" style={{ backgroundColor: category.color }} />{category.label}</div>{Array.from({ length: days }, (_, index) => {
    const day = `${month}-${`${index + 1}`.padStart(2, "0")}`;
    const done = entryFor(day).items.find((item) => item.categoryId === category.id)?.done;
    return <button data-testid={`habit-cell-${category.id}-${index + 1}`} key={day} onClick={() => navigate(`/day/${day}`)} className={`habit-cell ${done ? "habit-cell-filled" : ""}`} aria-label={`${category.label} ${index + 1}${done ? ", done" : ""}`}>{done && <Check className="size-3" />}</button>;
  })}</div>)}</div></div></section></div>;
}