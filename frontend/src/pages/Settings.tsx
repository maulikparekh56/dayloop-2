import { useRef, useState, type ChangeEvent } from "react";
import { Check, ChevronDown, ChevronUp, Download, FileUp, Moon, Plus, RotateCcw, Sun, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlanner, type ImportMode } from "@/context/PlannerContext";
import type { Palette } from "@/lib/planner";
import LayoutPicker from "@/components/LayoutPicker";
import AccountSection from "@/components/AccountSection";

const palettes: Array<{ id: Palette; name: string; description: string; colors: string[] }> = [
  { id: "amber", name: "Warm Productivity", description: "Parchment and focused amber", colors: ["#F7F5F0", "#D97706", "#1C1917"] },
  { id: "indigo", name: "Modern Slate", description: "Clean neutrals and confident indigo", colors: ["#F6F7FB", "#4F46E5", "#171A2B"] },
  { id: "forest", name: "Minimalist Forest", description: "Soft mineral tones and emerald", colors: ["#F3F7F4", "#167D5A", "#15231D"] },
];

export default function Settings() {
  const { categories, settings, updateCategory, moveCategory, addCategory, setWeekStart, setTheme, setPalette, resetData, exportSnapshot, importSnapshot } = usePlanner();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const commit = (id: string) => {
    if (draft.trim()) updateCategory(id, { label: draft.trim().slice(0, 60) });
    setEditingId(null);
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ format: "daily-planner-backup", version: 3, exportedAt: new Date().toISOString(), ...exportSnapshot() }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dayloop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    setImportFile(event.target.files?.[0] ?? null);
    setImportMessage("");
    setImportOpen(Boolean(event.target.files?.[0]));
  };

  const runImport = async () => {
    if (!importFile) return;
    try {
      const parsed: unknown = JSON.parse(await importFile.text());
      const result = await importSnapshot(parsed, importMode);
      setImportMessage(`Imported ${result.entries} daily entries and ${result.categories} categories. Goal sections, images, and tasks were included.`);
      setImportOpen(false);
      setImportFile(null);
      if (fileInput.current) fileInput.current.value = "";
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "The backup could not be imported.");
    }
  };

  return <div data-testid="settings-view" className="page-wrap"><div className="page-header"><div><p data-testid="settings-eyebrow" className="eyebrow">Your planner, your rules</p><h1 data-testid="settings-title" className="page-title">Settings</h1><p data-testid="settings-subtitle" className="page-subtitle">Shape categories, visual identity, backups, and your offline device experience.</p></div></div><div className="settings-grid">
    <AccountSection />
    <section data-testid="layout-settings-section" className="settings-section lg:col-span-2"><p className="eyebrow">Personal</p><h2 className="section-title">Starting layout</h2><p className="section-copy mt-2 mb-5">Renames your focus areas to fit how you plan. Notes you already wrote stay exactly where they are.</p><LayoutPicker /></section>
    <section data-testid="category-settings-section" className="settings-section"><div className="settings-section-header"><div><p className="eyebrow">Focus areas</p><h2 className="section-title">Categories</h2><p className="section-copy">Replace a label or add a category. Daily entries remain linked by category ID.</p></div><span data-testid="category-count" className="count-pill">{categories.length}/6</span></div><div data-testid="category-settings-list" className="mt-6 space-y-2">{categories.map((category, index) => <div data-testid={`settings-category-row-${category.id}`} key={category.id} className="settings-row"><span data-testid={`settings-category-color-${category.id}`} className="category-color" style={{ backgroundColor: category.color }} />{editingId === category.id ? <input data-testid={`settings-category-input-${category.id}`} aria-label={`Replace ${category.label} label`} autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={() => commit(category.id)} onKeyDown={(event) => { if (event.key === "Enter") commit(category.id); if (event.key === "Escape") setEditingId(null); }} maxLength={60} className="field-input h-8 flex-1" /> : <span data-testid={`settings-category-label-${category.id}`} className="flex-1 text-sm font-medium">{category.label}</span>}<button data-testid={`settings-category-edit-${category.id}`} aria-label={`Replace ${category.label} label`} onClick={() => { setEditingId(category.id); setDraft(category.label); }} className="text-action-button">Replace</button><button data-testid={`settings-category-up-${category.id}`} disabled={index === 0} aria-label={`Move ${category.label} up`} onClick={() => moveCategory(category.id, -1)} className="icon-button disabled:opacity-30"><ChevronUp className="size-3.5" /></button><button data-testid={`settings-category-down-${category.id}`} disabled={index === categories.length - 1} aria-label={`Move ${category.label} down`} onClick={() => moveCategory(category.id, 1)} className="icon-button disabled:opacity-30"><ChevronDown className="size-3.5" /></button></div>)}</div><Button data-testid="add-category-button" variant="outline" onClick={addCategory} disabled={categories.length >= 6} className="mt-5"><Plus className="size-4" /> Add new category</Button></section>
    <section data-testid="appearance-settings-section" className="settings-section"><p className="eyebrow">Appearance</p><h2 className="section-title">Theme & palette</h2><p className="section-copy mt-2">Available to everyone and stored offline on this device.</p><div className="mt-6"><p className="field-label">Mode</p><div className="grid grid-cols-2 gap-2"><button data-testid="theme-light-option" aria-pressed={settings.theme === "light"} onClick={() => setTheme("light")} className={`theme-option ${settings.theme === "light" ? "theme-option-active" : ""}`}><Sun className="size-4" /> Light</button><button data-testid="theme-dark-option" aria-pressed={settings.theme === "dark"} onClick={() => setTheme("dark")} className={`theme-option ${settings.theme === "dark" ? "theme-option-active" : ""}`}><Moon className="size-4" /> Dark</button></div></div><div className="mt-5"><p className="field-label">Brand palette</p><div data-testid="palette-options" className="space-y-2">{palettes.map((palette) => <button data-testid={`palette-option-${palette.id}`} key={palette.id} aria-pressed={settings.palette === palette.id} onClick={() => setPalette(palette.id)} className={`palette-option ${settings.palette === palette.id ? "palette-option-active" : ""}`}><span className="palette-swatches">{palette.colors.map((color) => <span key={color} style={{ backgroundColor: color }} />)}</span><span className="min-w-0 text-left"><strong>{palette.name}</strong><small>{palette.description}</small></span>{settings.palette === palette.id && <Check className="ml-auto size-4 text-primary" />}</button>)}</div></div></section>
    <section data-testid="planner-preferences-section" className="settings-section"><p className="eyebrow">Calendar</p><h2 className="section-title">Planner rhythm</h2><div className="mt-6"><label htmlFor="week-start" className="field-label">Week begins on</label><select id="week-start" data-testid="week-start-select" value={settings.weekStart} onChange={(event) => setWeekStart(event.target.value as "monday" | "sunday")} className="field-input"><option value="monday">Monday</option><option value="sunday">Sunday</option></select></div></section>
    <section data-testid="backup-section" className="settings-section lg:col-span-2"><div className="grid gap-6 lg:grid-cols-[1fr_auto]"><div><p className="eyebrow">Portable data</p><h2 className="section-title">Full backup & restore</h2><p className="section-copy mt-2">Export daily entries, tasks, goal sections, timestamped goal notes, attached images, and settings in one JSON file.</p></div><div className="flex flex-wrap items-start gap-2"><Button data-testid="export-backup-button" variant="outline" onClick={exportData}><Download className="size-4" /> Export full backup</Button><input ref={fileInput} data-testid="import-backup-file-input" type="file" accept="application/json,.json" onChange={chooseFile} className="sr-only" /><Button data-testid="import-backup-button" onClick={() => fileInput.current?.click()}><FileUp className="size-4" /> Import backup</Button></div></div>{importMessage && <p data-testid="import-status-message" aria-live="polite" className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">{importMessage}</p>}</section>
    <section data-testid="data-tools-section" className="settings-section lg:col-span-2"><p className="eyebrow">Local data</p><h2 className="section-title">Reset this device</h2><p className="section-copy mt-2">Clear daily entries, tasks, goals, images, custom categories, and preferences from this browser.</p><Button data-testid="reset-data-button" variant="outline" onClick={() => { if (window.confirm("Clear all Dayloop data on this device? This cannot be undone.")) resetData(); }} className="mt-5"><Trash2 className="size-4" /> Reset planner</Button><div data-testid="local-storage-note" className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><RotateCcw className="size-3.5" /> IndexedDB v3 · 100% offline</div></section>
  </div>{importOpen && importFile && <div data-testid="import-dialog" role="dialog" aria-modal="true" aria-labelledby="import-title" className="modal-backdrop"><div className="modal-card"><button data-testid="import-dialog-close-button" aria-label="Close import" onClick={() => setImportOpen(false)} className="absolute right-4 top-4 icon-button"><X className="size-4" /></button><p className="eyebrow">Review import</p><h2 id="import-title" data-testid="import-dialog-title" className="mt-2 font-heading text-2xl font-semibold">How should this backup be applied?</h2><p data-testid="import-file-name" className="mt-2 text-sm text-muted-foreground">{importFile.name}</p><div className="mt-6 grid gap-3"><label data-testid="import-mode-merge-label" className={`import-option ${importMode === "merge" ? "import-option-active" : ""}`}><input data-testid="import-mode-merge" type="radio" name="import-mode" checked={importMode === "merge"} onChange={() => setImportMode("merge")} /><span><strong>Add & merge</strong><small>Keep current data and add or update matching daily and goal records.</small></span></label><label data-testid="import-mode-replace-label" className={`import-option ${importMode === "replace" ? "import-option-active" : ""}`}><input data-testid="import-mode-replace" type="radio" name="import-mode" checked={importMode === "replace"} onChange={() => setImportMode("replace")} /><span><strong>Replace everything</strong><small>Remove this device’s planner data and restore the complete backup exactly.</small></span></label></div><div className="mt-6 flex justify-end gap-2"><Button data-testid="import-cancel-button" variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button><Button data-testid="import-confirm-button" onClick={runImport}>{importMode === "merge" ? "Add & merge" : "Replace all data"}</Button></div></div></div>}</div>;
}