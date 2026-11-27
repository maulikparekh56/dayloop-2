import { Check } from "lucide-react";
import { usePlanner } from "@/context/PlannerContext";
import { LAYOUTS } from "@/lib/planner";

export default function LayoutPicker({ compact = false }: { compact?: boolean }) {
  const { settings, applyLayout } = usePlanner();
  return <div data-testid="layout-picker" className={`grid gap-2 ${compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-3"}`}>{LAYOUTS.map((layout) => {
    const active = settings.layout === layout.id;
    return <button key={layout.id} type="button" data-testid={`layout-option-${layout.id}`} aria-pressed={active} onClick={() => applyLayout(layout.id)} className={`rounded-2xl border p-4 text-left transition-colors ${active ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted/50"}`}><span className="flex items-center justify-between"><strong className="font-heading">{layout.name}</strong>{active && <Check className="size-4 text-primary" />}</span><small className="mt-0.5 block text-muted-foreground">{layout.blurb}</small><span className="mt-2 block text-xs leading-5 text-muted-foreground">{layout.labels.join(" · ")}</span></button>;
  })}</div>;
}
