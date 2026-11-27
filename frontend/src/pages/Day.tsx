import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Clock3, Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import LayoutPicker from "@/components/LayoutPicker";
import { usePlanner } from "@/context/PlannerContext";
import { useAuth } from "@/lib/auth";
import { addDays, formatLongDate, isValidIso, todayIso } from "@/lib/planner";

export default function Day() {
  const { date: paramDate } = useParams();
  const date = isValidIso(paramDate) ? paramDate! : todayIso();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { categories, entries, settings, entryFor, updateEntry, updateItem, updateCategory, moveCategory } = usePlanner();
  const entry = entryFor(date);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const activeCategories = categories.slice(0, 6);
  const completed = activeCategories.filter((category) => entry.items.find((item) => item.categoryId === category.id)?.done).length;

  const commitLabel = (id: string) => {
    const label = draftLabel.trim();
    if (label) updateCategory(id, { label });
    setEditingId(null);
  };

  const firstRun = settings.layout === "" && !Object.values(entries).some((e) => e.items.some((i) => i.note || i.done));
  return <div data-testid="day-view" className="page-wrap"><div className="page-header"><div><p data-testid="day-eyebrow" className="eyebrow">Daily canvas · {completed}/{activeCategories.length} complete</p><h1 data-testid="day-title" className="page-title">{formatLongDate(date)}</h1><p data-testid="day-subtitle" className="page-subtitle">Make space for what matters, one small note at a time.</p></div><div className="flex items-center gap-2"><Button data-testid="prev-date-button" variant="outline" size="icon" onClick={() => navigate(`/day/${addDays(date, -1)}`)}><ArrowLeft /></Button><Button data-testid="today-button" variant="outline" onClick={() => navigate(`/day/${todayIso()}`)}>Today</Button><Button data-testid="next-date-button" variant="outline" size="icon" onClick={() => navigate(`/day/${addDays(date, 1)}`)}><ArrowRight /></Button></div></div>{firstRun && <section data-testid="layout-firstrun" className="mb-7 rounded-3xl border border-primary/30 bg-primary/5 p-5"><h2 className="font-heading text-xl font-semibold">How do you want to start?</h2><p className="mb-4 mt-1 text-sm text-muted-foreground">Pick a starting layout. You can rename any focus area later, and change layouts anytime in Settings.</p><LayoutPicker compact /></section>}<section data-testid="day-entry-controls" className="mb-7 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"><label data-testid="day-time-field" className="block max-w-xs"><span className="field-label"><Clock3 className="size-3.5" /> Focus time <span className="normal-case tracking-normal text-muted-foreground">optional</span></span><input data-testid="day-time-input" type="time" value={entry.time} onChange={(event) => updateEntry(date, { time: event.target.value })} className="field-input" /></label><div data-testid="day-save-state" className="flex items-center gap-2 text-xs text-muted-foreground"><span className="status-dot" /> {user ? "Saved on this device and synced to your account" : "Saved on this device only"}</div></section><div data-testid="day-category-list" className="grid gap-4 xl:grid-cols-2">{activeCategories.map((category, index) => {
    const item = entry.items.find((candidate) => candidate.categoryId === category.id) ?? { categoryId: category.id, note: "", done: false };
    return <Card key={category.id} data-testid={`category-card-${category.id}`} className={`category-card ${item.done ? "category-card-done" : ""}`}><CardHeader className="flex-row items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span data-testid={`category-color-${category.id}`} className="category-color" style={{ backgroundColor: category.color }} /><div className="min-w-0">{editingId === category.id ? <input data-testid={`category-label-input-${category.id}`} autoFocus value={draftLabel} onChange={(event) => setDraftLabel(event.target.value)} onBlur={() => commitLabel(category.id)} onKeyDown={(event) => { if (event.key === "Enter") commitLabel(category.id); }} className="field-input h-8 font-heading font-semibold" /> : <CardTitle data-testid={`category-label-${category.id}`} className={item.done ? "text-muted-foreground line-through" : ""}>{category.label}</CardTitle>}<p data-testid={`category-order-${category.id}`} className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Focus area {String(index + 1).padStart(2, "0")}</p></div></div><div className="flex items-center gap-1"><button data-testid={`category-edit-pencil-${category.id}`} aria-label={`Edit ${category.label}`} onClick={() => { setEditingId(category.id); setDraftLabel(category.label); }} className="icon-button"><Edit3 className="size-3.5" /></button><button data-testid={`category-move-up-${category.id}`} aria-label={`Move ${category.label} up`} disabled={index === 0} onClick={() => moveCategory(category.id, -1)} className="icon-button disabled:opacity-30"><ChevronUp className="size-3.5" /></button><button data-testid={`category-move-down-${category.id}`} aria-label={`Move ${category.label} down`} disabled={index === activeCategories.length - 1} onClick={() => moveCategory(category.id, 1)} className="icon-button disabled:opacity-30"><ChevronDown className="size-3.5" /></button></div></CardHeader><CardContent className="space-y-4"><textarea data-testid={`category-note-input-${category.id}`} aria-label={`${category.label} note`} value={item.note} onChange={(event) => updateItem(date, category.id, { note: event.target.value })} placeholder="What would make this feel complete?" className={`note-input ${item.done ? "text-muted-foreground" : ""}`} /><label data-testid={`category-done-label-${category.id}`} className="flex cursor-pointer items-center gap-3 text-sm text-muted-foreground"><Checkbox data-testid={`category-done-checkbox-${category.id}`} checked={item.done} onCheckedChange={(checked) => updateItem(date, category.id, { done: checked === true })} /><span className={item.done ? "font-medium text-emerald-700 dark:text-emerald-400" : ""}>{item.done ? "Done for today" : "Mark as done"}</span>{item.done && <Check className="ml-auto size-4 text-emerald-600" />}</label></CardContent></Card>;
  })}</div></div>;
}