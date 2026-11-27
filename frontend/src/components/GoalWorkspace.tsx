import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Check, Edit3, ImagePlus, Plus, Save, Target, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlanner } from "@/context/PlannerContext";
import { compressGoalImage, MAX_GOAL_IMAGES } from "@/lib/images";
import { formatGoalTimestamp, type GoalImage, type GoalKind } from "@/lib/planner";

interface GoalWorkspaceProps {
  kind: GoalKind;
}

const limits = {
  short: { min: 5, max: 10, title: "Short-Term Goals", eyebrow: "The next meaningful horizon", copy: "Capture focused outcomes without tying them to a calendar or daily timeline." },
  long: { min: 3, max: 5, title: "Long-Term Goals", eyebrow: "Direction before deadlines", copy: "Keep your wider ambitions visible, thoughtful, and separate from day-to-day planning." },
};

export default function GoalWorkspace({ kind }: GoalWorkspaceProps) {
  const { goalSections, goalEntries, addGoalSection, updateGoalSection, deleteGoalSection, addGoalEntry, updateGoalEntry, deleteGoalEntry } = usePlanner();
  const sections = useMemo(() => goalSections.filter((section) => section.kind === kind).sort((a, b) => a.order - b.order), [goalSections, kind]);
  const [selectedId, setSelectedId] = useState("");
  const activeId = sections.some((section) => section.id === selectedId) ? selectedId : sections[0]?.id ?? "";
  const activeSection = sections.find((section) => section.id === activeId);
  const entries = useMemo(() => goalEntries.filter((entry) => entry.kind === kind && entry.sectionId === activeId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [activeId, goalEntries, kind]);
  const [note, setNote] = useState("");
  const [images, setImages] = useState<GoalImage[]>([]);
  const [imageError, setImageError] = useState("");
  const [processingImages, setProcessingImages] = useState(false);
  const [addingSection, setAddingSection] = useState(false);
  const [sectionDraft, setSectionDraft] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const config = limits[kind];

  const pickImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    setImageError("");
    if (images.length + files.length > MAX_GOAL_IMAGES) {
      setImageError(`Add up to ${MAX_GOAL_IMAGES} images per entry.`);
      return;
    }
    setProcessingImages(true);
    try {
      const compressed: GoalImage[] = [];
      for (const file of files) compressed.push(await compressGoalImage(file));
      setImages((current) => [...current, ...compressed].slice(0, MAX_GOAL_IMAGES));
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "An image could not be attached.");
    } finally {
      setProcessingImages(false);
    }
  };

  const saveEntry = (event: FormEvent) => {
    event.preventDefault();
    if (!activeId || !note.trim()) return;
    addGoalEntry(activeId, kind, note, images);
    setNote("");
    setImages([]);
    setImageError("");
  };

  const saveSection = (event: FormEvent) => {
    event.preventDefault();
    if (!sectionDraft.trim()) return;
    addGoalSection(kind, sectionDraft);
    setSectionDraft("");
    setAddingSection(false);
  };

  const commitRename = (id: string) => {
    if (renameDraft.trim()) updateGoalSection(id, renameDraft);
    setRenamingId(null);
  };

  const commitEntryEdit = (id: string) => {
    if (editDraft.trim()) updateGoalEntry(id, editDraft);
    setEditingEntryId(null);
  };

  return <div data-testid={`${kind}-term-goals-view`} className="page-wrap"><div className="page-header"><div><p data-testid={`${kind}-term-goals-eyebrow`} className="eyebrow">{config.eyebrow}</p><h1 data-testid={`${kind}-term-goals-title`} className="page-title">{config.title}</h1><p data-testid={`${kind}-term-goals-subtitle`} className="page-subtitle">{config.copy}</p></div><div data-testid={`${kind}-term-section-count`} className="count-pill">{sections.length} sections · {config.min}–{config.max}</div></div><section data-testid={`${kind}-term-section-tabs-panel`} className="goal-tabs-panel"><div data-testid={`${kind}-term-section-tabs`} role="tablist" aria-label={`${config.title} sections`} className="goal-tabs">{sections.map((section) => <div key={section.id} className={`goal-tab-shell ${section.id === activeId ? "goal-tab-shell-active" : ""}`}>{renamingId === section.id ? <input data-testid={`goal-section-rename-input-${section.id}`} autoFocus value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} onBlur={() => commitRename(section.id)} onKeyDown={(event) => { if (event.key === "Enter") commitRename(section.id); if (event.key === "Escape") setRenamingId(null); }} maxLength={60} className="goal-tab-input" /> : <button data-testid={`goal-section-tab-${section.id}`} role="tab" aria-selected={section.id === activeId} onClick={() => setSelectedId(section.id)} className="goal-tab-button">{section.label}</button>}<button data-testid={`goal-section-rename-${section.id}`} aria-label={`Rename ${section.label}`} onClick={() => { setRenamingId(section.id); setRenameDraft(section.label); }} className="goal-tab-action"><Edit3 className="size-3" /></button>{sections.length > config.min && <button data-testid={`goal-section-delete-${section.id}`} aria-label={`Delete ${section.label}`} onClick={() => { if (window.confirm(`Delete ${section.label} and its entries?`)) deleteGoalSection(section.id); }} className="goal-tab-action hover:text-destructive"><X className="size-3" /></button>}</div>)}{sections.length < config.max && <button data-testid={`${kind}-term-add-section-button`} onClick={() => setAddingSection(true)} className="goal-add-tab"><Plus className="size-3.5" /> Add section</button>}</div>{addingSection && <form data-testid={`${kind}-term-add-section-form`} onSubmit={saveSection} className="mt-4 flex max-w-md gap-2"><input data-testid={`${kind}-term-new-section-input`} autoFocus value={sectionDraft} onChange={(event) => setSectionDraft(event.target.value)} placeholder="Section name" maxLength={60} className="field-input" /><Button data-testid={`${kind}-term-save-section-button`} type="submit" disabled={!sectionDraft.trim()}><Check className="size-4" /> Add</Button><Button data-testid={`${kind}-term-cancel-section-button`} type="button" variant="outline" onClick={() => setAddingSection(false)}>Cancel</Button></form>}</section><div className="grid gap-5 xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]"><section data-testid={`${kind}-term-entry-composer`} className="settings-section h-fit"><p className="eyebrow">New entry</p><h2 data-testid={`${kind}-term-active-section-title`} className="section-title">{activeSection?.label ?? "Goal section"}</h2><p data-testid={`${kind}-term-entry-help`} className="section-copy mt-2">Write the outcome, idea, or progress note you want to keep. Creation time is recorded automatically.</p><form data-testid={`${kind}-term-entry-form`} onSubmit={saveEntry} className="mt-6 space-y-4"><div><label htmlFor={`${kind}-goal-note`} className="field-label">Goal note</label><textarea id={`${kind}-goal-note`} data-testid={`${kind}-term-entry-note-input`} value={note} onChange={(event) => setNote(event.target.value)} maxLength={10000} placeholder="Describe the goal or record meaningful progress…" className="note-input min-h-40" /></div><div><div className="flex items-center justify-between"><span className="field-label mb-0"><Camera className="size-3.5" /> Images · optional</span><span data-testid={`${kind}-term-image-count`} className="text-xs text-muted-foreground">{images.length}/{MAX_GOAL_IMAGES}</span></div><input ref={imageInput} data-testid={`${kind}-term-image-input`} type="file" accept="image/*" multiple onChange={pickImages} className="sr-only" /><button data-testid={`${kind}-term-attach-image-button`} type="button" disabled={images.length >= MAX_GOAL_IMAGES || processingImages} onClick={() => imageInput.current?.click()} className="goal-image-picker"><ImagePlus className="size-4" /> {processingImages ? "Compressing locally…" : "Attach images"}<span>JPEG, PNG or WebP · 5 MB each</span></button>{imageError && <p data-testid={`${kind}-term-image-error`} role="alert" className="mt-2 text-xs text-destructive">{imageError}</p>}{images.length > 0 && <div data-testid={`${kind}-term-image-preview-list`} className="mt-3 grid grid-cols-3 gap-2">{images.map((image) => <div data-testid={`goal-image-preview-${image.id}`} key={image.id} className="goal-image-preview"><img src={image.dataUrl} alt={image.name} /><button data-testid={`goal-image-remove-${image.id}`} type="button" aria-label={`Remove ${image.name}`} onClick={() => setImages((current) => current.filter((candidate) => candidate.id !== image.id))}><X className="size-3" /></button></div>)}</div>}</div><Button data-testid={`${kind}-term-save-entry-button`} type="submit" disabled={!note.trim() || processingImages} className="w-full"><Save className="size-4" /> Save goal entry</Button></form></section><section data-testid={`${kind}-term-entry-list-panel`} className="settings-section"><div className="flex items-center justify-between"><div><p className="eyebrow">Saved offline</p><h2 data-testid={`${kind}-term-entry-list-title`} className="section-title">{activeSection?.label ?? "Entries"}</h2></div><span data-testid={`${kind}-term-entry-count`} className="count-pill">{entries.length} entries</span></div>{entries.length === 0 ? <div data-testid={`${kind}-term-empty-state`} className="goal-empty-state"><Target className="mx-auto size-8 text-primary" /><p className="mt-3 font-heading font-semibold">This section is ready for direction</p><p className="mt-1 text-sm text-muted-foreground">Your first note will appear here with its exact creation time.</p></div> : <div data-testid={`${kind}-term-entry-list`} className="mt-6 space-y-4">{entries.map((entry) => <article data-testid={`goal-entry-${entry.id}`} key={entry.id} className="goal-entry-card"><div className="flex items-start justify-between gap-4"><div data-testid={`goal-entry-metadata-${entry.id}`} className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground"><span data-testid={`goal-entry-created-${entry.id}`}>Created {formatGoalTimestamp(entry.createdAt)}</span>{entry.updatedAt !== entry.createdAt && <span data-testid={`goal-entry-edited-${entry.id}`} className="text-primary">Edited {formatGoalTimestamp(entry.updatedAt)}</span>}</div><div className="flex shrink-0 gap-1"><button data-testid={`goal-entry-edit-${entry.id}`} aria-label="Edit goal entry" onClick={() => { setEditingEntryId(entry.id); setEditDraft(entry.note); }} className="icon-button"><Edit3 className="size-3.5" /></button><button data-testid={`goal-entry-delete-${entry.id}`} aria-label="Delete goal entry" onClick={() => { if (window.confirm("Delete this goal entry?")) deleteGoalEntry(entry.id); }} className="icon-button hover:text-destructive"><Trash2 className="size-3.5" /></button></div></div>{editingEntryId === entry.id ? <div className="mt-4"><textarea data-testid={`goal-entry-edit-input-${entry.id}`} autoFocus value={editDraft} onChange={(event) => setEditDraft(event.target.value)} maxLength={10000} className="note-input min-h-32" /><div className="mt-2 flex justify-end gap-2"><Button data-testid={`goal-entry-edit-cancel-${entry.id}`} variant="outline" size="sm" onClick={() => setEditingEntryId(null)}>Cancel</Button><Button data-testid={`goal-entry-edit-save-${entry.id}`} size="sm" onClick={() => commitEntryEdit(entry.id)}><Save className="size-3.5" /> Save edit</Button></div></div> : <p data-testid={`goal-entry-note-${entry.id}`} className="mt-4 whitespace-pre-wrap text-sm leading-7">{entry.note}</p>}{entry.images.length > 0 && <div data-testid={`goal-entry-images-${entry.id}`} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{entry.images.map((image) => <a data-testid={`goal-entry-image-${image.id}`} key={image.id} href={image.dataUrl} target="_blank" rel="noreferrer" className="group goal-entry-image"><img src={image.dataUrl} alt={image.name} /><span>{image.name}</span></a>)}</div>}</article>)}</div>}</section></div></div>;
}
