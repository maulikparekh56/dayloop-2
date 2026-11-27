import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { deleteGoalEntry as deleteGoalEntryFromDb, deleteGoalSection as deleteGoalSectionFromDb, deletePlannerData, deleteTask as deleteTaskFromDb, getPlannerSnapshot, putCategory, putEntry, putGoalEntry, putGoalSection, putSetting, putTask, replacePlannerSnapshot } from "@/lib/db";
import { REMOTE_APPLIED_EVENT } from "@/lib/sync";
import { LAYOUTS, layoutCategories, DEFAULT_CATEGORIES, DEFAULT_GOAL_SECTIONS, DEFAULT_SETTINGS, type Category, type Entry, type GoalEntry, type GoalImage, type GoalKind, type GoalSection, type Palette, type PlannerItem, type PlannerSettings, type PlannerSnapshot, type PlannerTask, type TaskHorizon, type Theme, type WeekStart } from "@/lib/planner";

export type ImportMode = "replace" | "merge";

interface PlannerContextValue {
  categories: Category[];
  entries: Record<string, Entry>;
  settings: PlannerSettings;
  tasks: PlannerTask[];
  goalSections: GoalSection[];
  goalEntries: GoalEntry[];
  ready: boolean;
  updateEntry: (date: string, change: Partial<Entry>) => void;
  updateItem: (date: string, categoryId: string, change: Partial<PlannerItem>) => void;
  updateCategory: (id: string, change: Partial<Category>) => void;
  moveCategory: (id: string, direction: -1 | 1) => void;
  addCategory: () => void;
  setWeekStart: (weekStart: WeekStart) => void;
  setTheme: (theme: Theme) => void;
  setPalette: (palette: Palette) => void;
  applyLayout: (layoutId: string) => void;
  resetData: () => void;
  exportSnapshot: () => PlannerSnapshot;
  importSnapshot: (input: unknown, mode: ImportMode) => Promise<{ categories: number; entries: number }>;
  addTask: (title: string, horizon: TaskHorizon, dueDate: string) => void;
  updateTask: (id: string, change: Partial<PlannerTask>) => void;
  deleteTask: (id: string) => void;
  addGoalSection: (kind: GoalKind, label: string) => void;
  updateGoalSection: (id: string, label: string) => void;
  deleteGoalSection: (id: string) => void;
  addGoalEntry: (sectionId: string, kind: GoalKind, note: string, images: GoalImage[]) => void;
  updateGoalEntry: (id: string, note: string) => void;
  deleteGoalEntry: (id: string) => void;
  entryFor: (date: string) => Entry;
  canAccessDate: (date: string) => boolean;
}

const PlannerContext = createContext<PlannerContextValue | null>(null);

const emptyEntry = (date: string): Entry => ({ date, time: "", items: [] });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const enforceGoalSectionLimits = (sections: GoalSection[]) => {
  const result: GoalSection[] = [];
  (["short", "long"] as GoalKind[]).forEach((kind) => {
    const minimum = kind === "short" ? 5 : 3;
    const maximum = kind === "short" ? 10 : 5;
    const seen = new Set<string>();
    const bounded = sections
      .filter((section) => section.kind === kind && section.label.trim())
      .sort((a, b) => a.order - b.order)
      .filter((section) => {
        if (seen.has(section.id)) return false;
        seen.add(section.id);
        return true;
      })
      .slice(0, maximum);
    DEFAULT_GOAL_SECTIONS.filter((section) => section.kind === kind).forEach((section) => {
      if (bounded.length < minimum && !seen.has(section.id)) {
        seen.add(section.id);
        bounded.push(section);
      }
    });
    result.push(...bounded.map((section, index) => ({ ...section, order: index + 1 })));
  });
  return result;
};

const normalizeBackup = (input: unknown): PlannerSnapshot => {
  if (!isRecord(input) || !Array.isArray(input.categories) || !Array.isArray(input.entries)) throw new Error("Choose a Dayloop JSON backup file.");
  const categories: Category[] = input.categories.filter(isRecord).map((category, index) => ({
    id: typeof category.id === "string" && category.id ? category.id : `imported_${index + 1}`,
    label: typeof category.label === "string" ? category.label.trim().slice(0, 60) : "Imported category",
    order: index + 1,
    color: typeof category.color === "string" ? category.color : DEFAULT_CATEGORIES[index % DEFAULT_CATEGORIES.length].color,
  })).filter((category) => category.label.length > 0).slice(0, 6);
  if (!categories.length) throw new Error("The backup needs at least one category.");
  const entries: Entry[] = input.entries.filter(isRecord).map((entry) => {
    const date = typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) ? entry.date : "";
    const items = Array.isArray(entry.items) ? entry.items.filter(isRecord).map((item) => ({
      categoryId: typeof item.categoryId === "string" ? item.categoryId : "",
      note: typeof item.note === "string" ? item.note.slice(0, 5000) : "",
      done: item.done === true,
    })).filter((item) => item.categoryId) : [];
    return { date, time: typeof entry.time === "string" ? entry.time : "", items };
  }).filter((entry) => entry.date);
  const incomingSettings = isRecord(input.settings) ? input.settings : {};
  const settings: PlannerSettings = {
    weekStart: incomingSettings.weekStart === "sunday" ? "sunday" : "monday",
    theme: incomingSettings.theme === "dark" ? "dark" : "light",
    palette: incomingSettings.palette === "indigo" || incomingSettings.palette === "forest" ? incomingSettings.palette : "amber",
    unlocked: incomingSettings.unlocked === true,
    licenseKey: typeof incomingSettings.licenseKey === "string" ? incomingSettings.licenseKey.slice(0, 80) : "",
    layout: typeof incomingSettings.layout === "string" ? incomingSettings.layout.slice(0, 30) : "",
  };
  const tasks: PlannerTask[] = Array.isArray(input.tasks) ? input.tasks.filter(isRecord).map((task) => ({
    id: typeof task.id === "string" && task.id ? task.id : `task_${crypto.randomUUID()}`,
    title: typeof task.title === "string" ? task.title.trim().slice(0, 240) : "",
    horizon: (task.horizon === "long" ? "long" : "short") as TaskHorizon,
    dueDate: typeof task.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) ? task.dueDate : "",
    done: task.done === true,
    createdAt: typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString(),
  })).filter((task) => task.title) : [];
  const rawGoalSections: GoalSection[] = Array.isArray(input.goalSections) ? input.goalSections.filter(isRecord).map((section, index) => ({
    id: typeof section.id === "string" && section.id ? section.id : `goal-section-${crypto.randomUUID()}`,
    kind: (section.kind === "long" ? "long" : "short") as GoalKind,
    label: typeof section.label === "string" ? section.label.trim().slice(0, 60) : `Goal area ${index + 1}`,
    order: typeof section.order === "number" ? section.order : index + 1,
  })).filter((section) => section.label) : DEFAULT_GOAL_SECTIONS;
  const goalSections = enforceGoalSectionLimits(rawGoalSections);
  const allowedGoalSectionIds = new Set(goalSections.map((section) => section.id));
  const goalEntries: GoalEntry[] = Array.isArray(input.goalEntries) ? input.goalEntries.filter(isRecord).map((entry) => ({
    id: typeof entry.id === "string" && entry.id ? entry.id : `goal-entry-${crypto.randomUUID()}`,
    sectionId: typeof entry.sectionId === "string" ? entry.sectionId : "",
    kind: (entry.kind === "long" ? "long" : "short") as GoalKind,
    note: typeof entry.note === "string" ? entry.note.slice(0, 10000) : "",
    createdAt: typeof entry.createdAt === "string" ? entry.createdAt : new Date().toISOString(),
    updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : typeof entry.createdAt === "string" ? entry.createdAt : new Date().toISOString(),
    images: Array.isArray(entry.images) ? entry.images.filter(isRecord).map((image) => ({
      id: typeof image.id === "string" ? image.id : crypto.randomUUID(),
      name: typeof image.name === "string" ? image.name.slice(0, 120) : "Goal image",
      type: typeof image.type === "string" ? image.type : "image/jpeg",
      dataUrl: typeof image.dataUrl === "string" && image.dataUrl.startsWith("data:image/") ? image.dataUrl : "",
    })).filter((image) => image.dataUrl).slice(0, 3) : [],
  })).filter((entry) => entry.sectionId && entry.note && allowedGoalSectionIds.has(entry.sectionId)) : [];
  return { categories, entries, settings, tasks, goalSections, goalEntries };
};

export function PlannerProvider({ children }: { children: ReactNode }) {
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [settings, setSettings] = useState<PlannerSettings>(() => ({
    ...DEFAULT_SETTINGS,
    theme: localStorage.getItem("daily-planner-theme") === "dark" ? "dark" : "light",
    palette: localStorage.getItem("daily-planner-palette") === "indigo" || localStorage.getItem("daily-planner-palette") === "forest" ? localStorage.getItem("daily-planner-palette") as Palette : "amber",
  }));
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [goalSections, setGoalSections] = useState<GoalSection[]>(DEFAULT_GOAL_SECTIONS);
  const [goalEntries, setGoalEntries] = useState<GoalEntry[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const load = () => getPlannerSnapshot()
      .then((snapshot) => {
        setCategories(snapshot.categories.length ? snapshot.categories : DEFAULT_CATEGORIES);
        setEntries(Object.fromEntries(snapshot.entries.map((entry) => [entry.date, entry])));
        setSettings(snapshot.settings);
        setTasks(snapshot.tasks);
        setGoalSections(snapshot.goalSections.length ? snapshot.goalSections : DEFAULT_GOAL_SECTIONS);
        setGoalEntries(snapshot.goalEntries);
      })
      .catch(() => setReady(true))
      .finally(() => setReady(true));
    void load();
    // Changes that arrived from the server (another device, or the first sync after signing in)
    window.addEventListener(REMOTE_APPLIED_EVENT, load);
    return () => window.removeEventListener(REMOTE_APPLIED_EVENT, load);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.theme === "dark");
    document.documentElement.dataset.palette = settings.palette;
    localStorage.setItem("daily-planner-theme", settings.theme);
    localStorage.setItem("daily-planner-palette", settings.palette);
  }, [settings.palette, settings.theme]);

  const entryFor = (date: string) => entries[date] ?? emptyEntry(date);

  const updateEntry = (date: string, change: Partial<Entry>) => {
    setEntries((current) => {
      const next = { ...(current[date] ?? emptyEntry(date)), ...change };
      void putEntry(next);
      return { ...current, [date]: next };
    });
  };

  const updateItem = (date: string, categoryId: string, change: Partial<PlannerItem>) => {
    setEntries((current) => {
      const entry = current[date] ?? emptyEntry(date);
      const existing = entry.items.find((item) => item.categoryId === categoryId) ?? { categoryId, note: "", done: false };
      const items = entry.items.filter((item) => item.categoryId !== categoryId).concat({ ...existing, ...change });
      const next = { ...entry, items };
      void putEntry(next);
      return { ...current, [date]: next };
    });
  };

  const updateCategory = (id: string, change: Partial<Category>) => {
    setCategories((current) => current.map((category) => (category.id === id ? { ...category, ...change } : category)));
    const category = categories.find((item) => item.id === id);
    if (category) void putCategory({ ...category, ...change });
  };

  const moveCategory = (id: string, direction: -1 | 1) => {
    const sorted = [...categories].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((category) => category.id === id);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= sorted.length) return;
    [sorted[index], sorted[swapIndex]] = [sorted[swapIndex], sorted[index]];
    const reordered = sorted.map((category, itemIndex) => ({ ...category, order: itemIndex + 1 }));
    setCategories(reordered);
    reordered.forEach((category) => void putCategory(category));
  };

  const addCategory = () => {
    if (categories.length >= 6) return;
    const colors = ["#3B82F6", "#6366F1", "#059669", "#D97706", "#8B5CF6", "#EC4899"];
    const category: Category = { id: `cat_${Date.now()}`, label: "New category", order: categories.length + 1, color: colors[categories.length] };
    setCategories((current) => [...current, category]);
    void putCategory(category);
  };

  const setWeekStart = (weekStart: WeekStart) => {
    setSettings((current) => ({ ...current, weekStart }));
    void putSetting("weekStart", weekStart);
  };

  const setTheme = (theme: Theme) => {
    setSettings((current) => ({ ...current, theme }));
    void putSetting("theme", theme);
  };

  const setPalette = (palette: Palette) => {
    setSettings((current) => ({ ...current, palette }));
    void putSetting("palette", palette);
  };

  // Rename the focus areas to a starting layout. Category ids stay the same, so existing notes stay where they are.
  const applyLayout = (layoutId: string) => {
    if (!LAYOUTS.some((layout) => layout.id === layoutId)) return;
    const template = layoutCategories(layoutId);
    const next = categories.map((category, index) => (template[index] ? { ...category, label: template[index].label, color: template[index].color } : category));
    setCategories(next);
    next.forEach((category) => void putCategory(category));
    setSettings((current) => ({ ...current, layout: layoutId }));
    void putSetting("layout", layoutId);
  };

  const resetData = () => {
    void deletePlannerData().then(() => {
      setCategories(DEFAULT_CATEGORIES);
      setEntries({});
      setSettings(DEFAULT_SETTINGS);
      setTasks([]);
      setGoalSections(DEFAULT_GOAL_SECTIONS);
      setGoalEntries([]);
    });
  };

  const exportSnapshot = (): PlannerSnapshot => ({ categories, entries: Object.values(entries), settings, tasks, goalSections, goalEntries });

  const importSnapshot = async (input: unknown, mode: ImportMode) => {
    const incoming = normalizeBackup(input);
    const mergedCategories = mode === "replace" ? incoming.categories : [...categories];
    if (mode === "merge") {
      incoming.categories.forEach((category) => {
        const existingIndex = mergedCategories.findIndex((current) => current.id === category.id);
        if (existingIndex >= 0) mergedCategories[existingIndex] = { ...mergedCategories[existingIndex], ...category };
        else if (mergedCategories.length < 6 && !mergedCategories.some((current) => current.label.toLowerCase() === category.label.toLowerCase())) mergedCategories.push(category);
      });
    }
    const finalCategories = mergedCategories.slice(0, 6).map((category, index) => ({ ...category, order: index + 1 }));
    const finalEntries = mode === "replace" ? incoming.entries : [...Object.values(entries)];
    if (mode === "merge") incoming.entries.forEach((incomingEntry) => {
      const entryIndex = finalEntries.findIndex((entry) => entry.date === incomingEntry.date);
      if (entryIndex < 0) finalEntries.push(incomingEntry);
      else {
        const current = finalEntries[entryIndex];
        const items = [...current.items];
        incomingEntry.items.forEach((item) => {
          const itemIndex = items.findIndex((currentItem) => currentItem.categoryId === item.categoryId);
          if (itemIndex >= 0) items[itemIndex] = item;
          else items.push(item);
        });
        finalEntries[entryIndex] = { ...current, time: incomingEntry.time || current.time, items };
      }
    });
    const finalSettings = mode === "replace" ? incoming.settings : { ...settings, weekStart: incoming.settings.weekStart };
    const finalTasks = mode === "replace" ? incoming.tasks : [...tasks];
    if (mode === "merge") incoming.tasks.forEach((task) => {
      const index = finalTasks.findIndex((current) => current.id === task.id);
      if (index >= 0) finalTasks[index] = task;
      else finalTasks.push(task);
    });
    const mergedGoalSections = mode === "replace" ? [...incoming.goalSections] : [...goalSections];
    if (mode === "merge") incoming.goalSections.forEach((section) => {
      const index = mergedGoalSections.findIndex((current) => current.id === section.id);
      if (index >= 0) mergedGoalSections[index] = section;
      else {
        const maximum = section.kind === "short" ? 10 : 5;
        if (mergedGoalSections.filter((current) => current.kind === section.kind).length < maximum) mergedGoalSections.push(section);
      }
    });
    const finalGoalSections = enforceGoalSectionLimits(mergedGoalSections);
    const allowedGoalSectionIds = new Set(finalGoalSections.map((section) => section.id));
    const finalGoalEntries = mode === "replace" ? incoming.goalEntries : [...goalEntries];
    if (mode === "merge") incoming.goalEntries.forEach((entry) => {
      const index = finalGoalEntries.findIndex((current) => current.id === entry.id);
      if (index >= 0) finalGoalEntries[index] = entry;
      else finalGoalEntries.push(entry);
    });
    const boundedGoalEntries = finalGoalEntries.filter((entry) => allowedGoalSectionIds.has(entry.sectionId));
    await replacePlannerSnapshot({ categories: finalCategories, entries: finalEntries, settings: finalSettings, tasks: finalTasks, goalSections: finalGoalSections, goalEntries: boundedGoalEntries });
    setCategories(finalCategories);
    setEntries(Object.fromEntries(finalEntries.map((entry) => [entry.date, entry])));
    setSettings(finalSettings);
    setTasks(finalTasks);
    setGoalSections(finalGoalSections);
    setGoalEntries(boundedGoalEntries);
    return { categories: finalCategories.length, entries: finalEntries.length };
  };

  const addTask = (title: string, horizon: TaskHorizon, dueDate: string) => {
    const task: PlannerTask = { id: crypto.randomUUID(), title: title.trim(), horizon, dueDate, done: false, createdAt: new Date().toISOString() };
    if (!task.title) return;
    setTasks((current) => [task, ...current]);
    void putTask(task);
  };

  const updateTask = (id: string, change: Partial<PlannerTask>) => {
    setTasks((current) => current.map((task) => {
      if (task.id !== id) return task;
      const next = { ...task, ...change };
      void putTask(next);
      return next;
    }));
  };

  const deleteTask = (id: string) => {
    setTasks((current) => current.filter((task) => task.id !== id));
    void deleteTaskFromDb(id);
  };

  const addGoalSection = (kind: GoalKind, label: string) => {
    const sections = goalSections.filter((section) => section.kind === kind);
    const max = kind === "short" ? 10 : 5;
    if (sections.length >= max || !label.trim()) return;
    const section: GoalSection = { id: `${kind}-goal-${crypto.randomUUID()}`, kind, label: label.trim().slice(0, 60), order: sections.length + 1 };
    setGoalSections((current) => [...current, section]);
    void putGoalSection(section);
  };

  const updateGoalSection = (id: string, label: string) => {
    setGoalSections((current) => current.map((section) => {
      if (section.id !== id || !label.trim()) return section;
      const next = { ...section, label: label.trim().slice(0, 60) };
      void putGoalSection(next);
      return next;
    }));
  };

  const deleteGoalSection = (id: string) => {
    const section = goalSections.find((candidate) => candidate.id === id);
    if (!section) return;
    const minimum = section.kind === "short" ? 5 : 3;
    if (goalSections.filter((candidate) => candidate.kind === section.kind).length <= minimum) return;
    setGoalSections((current) => current.filter((candidate) => candidate.id !== id));
    setGoalEntries((current) => current.filter((entry) => entry.sectionId !== id));
    void deleteGoalSectionFromDb(id);
  };

  const addGoalEntry = (sectionId: string, kind: GoalKind, note: string, images: GoalImage[]) => {
    if (!note.trim()) return;
    const now = new Date().toISOString();
    const entry: GoalEntry = { id: crypto.randomUUID(), sectionId, kind, note: note.trim().slice(0, 10000), createdAt: now, updatedAt: now, images: images.slice(0, 3) };
    setGoalEntries((current) => [entry, ...current]);
    void putGoalEntry(entry);
  };

  const updateGoalEntry = (id: string, note: string) => {
    setGoalEntries((current) => current.map((entry) => {
      if (entry.id !== id || !note.trim()) return entry;
      const next = { ...entry, note: note.trim().slice(0, 10000), updatedAt: new Date().toISOString() };
      void putGoalEntry(next);
      return next;
    }));
  };

  const deleteGoalEntry = (id: string) => {
    setGoalEntries((current) => current.filter((entry) => entry.id !== id));
    void deleteGoalEntryFromDb(id);
  };

  const value: PlannerContextValue = {
    categories,
    entries,
    settings,
    tasks,
    goalSections,
    goalEntries,
    ready,
    updateEntry,
    updateItem,
    updateCategory,
    moveCategory,
    addCategory,
    setWeekStart,
    setTheme,
    setPalette,
    applyLayout,
    resetData,
    exportSnapshot,
    importSnapshot,
    addTask,
    updateTask,
    deleteTask,
    addGoalSection,
    updateGoalSection,
    deleteGoalSection,
    addGoalEntry,
    updateGoalEntry,
    deleteGoalEntry,
    entryFor,
    canAccessDate: () => true,
  };

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export const usePlanner = () => {
  const context = useContext(PlannerContext);
  if (!context) throw new Error("usePlanner must be used inside PlannerProvider");
  return context;
};
