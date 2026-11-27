import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlanner } from "@/context/PlannerContext";
import { addDays, formatShortDate, isValidIso, startOfWeek, todayIso } from "@/lib/planner";

export default function Week() {
  const { yearWeek } = useParams();
  const navigate = useNavigate();
  const { categories, settings, entryFor } = usePlanner();
  const anchor = isValidIso(yearWeek) ? yearWeek! : todayIso();
  const weekStart = startOfWeek(anchor, settings.weekStart);
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const activeCategories = categories.slice(0, 6);
  return <div data-testid="week-view" className="page-wrap"><div className="page-header"><div><p data-testid="week-eyebrow" className="eyebrow">Weekly pulse</p><h1 data-testid="week-title" className="page-title">{formatShortDate(days[0])} — {formatShortDate(days[6])}</h1><p data-testid="week-subtitle" className="page-subtitle">One cell per focus area, one click to expand the day.</p></div><div className="flex items-center gap-2"><Button data-testid="week-prev-button" variant="outline" size="icon" onClick={() => navigate(`/week/${addDays(weekStart, -7)}`)}><ArrowLeft /></Button><Button data-testid="week-today-button" variant="outline" onClick={() => navigate(`/week/${todayIso()}`)}>This week</Button><Button data-testid="week-next-button" variant="outline" size="icon" onClick={() => navigate(`/week/${addDays(weekStart, 7)}`)}><ArrowRight /></Button></div></div><section data-testid="week-table-card" className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"><div className="overflow-x-auto"><table data-testid="week-table" className="planner-table"><thead><tr><th data-testid="week-category-heading" className="planner-table-label">Category</th>{days.map((day) => <th data-testid={`week-day-heading-${day}`} key={day} className={day === todayIso() ? "planner-table-today" : ""}>{new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(new Date(`${day}T12:00:00`))}<span>{formatShortDate(day)}</span></th>)}</tr></thead><tbody>{activeCategories.map((category) => <tr data-testid={`week-category-row-${category.id}`} key={category.id}><th><span className="category-color mr-2 inline-block align-middle" style={{ backgroundColor: category.color }} />{category.label}</th>{days.map((day) => {
    const item = entryFor(day).items.find((candidate) => candidate.categoryId === category.id);
    return <td key={day}><button data-testid={`week-cell-${category.id}-${day}`} onClick={() => navigate(`/day/${day}`)} className="week-cell">{item?.done ? <Check className="mx-auto size-4 text-emerald-600" /> : item?.note ? <span className="line-clamp-2">{item.note}</span> : <span className="text-muted-foreground">—</span>}</button></td>;
  })}</tr>)}</tbody></table></div></section></div>;
}