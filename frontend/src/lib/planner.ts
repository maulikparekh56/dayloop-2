export type Theme = "light" | "dark";
export type WeekStart = "monday" | "sunday";
export type TaskHorizon = "short" | "long";
export type GoalKind = "short" | "long";
export type Palette = "amber" | "indigo" | "forest";

export interface Category {
  id: string;
  label: string;
  order: number;
  color: string;
}

export interface PlannerItem {
  categoryId: string;
  note: string;
  done: boolean;
}

export interface Entry {
  date: string;
  time: string;
  items: PlannerItem[];
}

export interface PlannerSettings {
  weekStart: WeekStart;
  theme: Theme;
  palette: Palette;
  unlocked: boolean;
  licenseKey: string;
  layout: string; // which starting layout was chosen ("" = not chosen yet)
}

export interface GoalSection {
  id: string;
  kind: GoalKind;
  label: string;
  order: number;
}

export interface GoalImage {
  id: string;
  name: string;
  type: string;
  dataUrl: string;
}

export interface GoalEntry {
  id: string;
  sectionId: string;
  kind: GoalKind;
  note: string;
  createdAt: string;
  updatedAt: string;
  images: GoalImage[];
}

export interface PlannerTask {
  id: string;
  title: string;
  horizon: TaskHorizon;
  dueDate: string;
  done: boolean;
  createdAt: string;
}

export interface PlannerSnapshot {
  categories: Category[];
  entries: Entry[];
  settings: PlannerSettings;
  tasks: PlannerTask[];
  goalSections: GoalSection[];
  goalEntries: GoalEntry[];
}

const COLORS = ["#3B82F6", "#6366F1", "#059669", "#D97706", "#8B5CF6"];
const labelled = (labels: string[]): Category[] => labels.map((label, index) => ({ id: `cat_${index + 1}`, label, order: index + 1, color: COLORS[index] }));

// Starting layouts for the five daily focus areas. Anyone can rename them later.
export interface Layout { id: string; name: string; blurb: string; labels: string[] }
export const LAYOUTS: Layout[] = [
  { id: "general", name: "Everyday", blurb: "A balanced day for anyone", labels: ["Top priorities", "Work", "Health & fitness", "Learning", "Home & personal"] },
  { id: "student", name: "Student", blurb: "Classes, study and a life", labels: ["Classes", "Assignments", "Revision", "Health & exercise", "Personal"] },
  { id: "professional", name: "Professional", blurb: "Focus time for work", labels: ["Top priorities", "Meetings & calls", "Deep work", "Learning", "Personal"] },
  { id: "wellness", name: "Health & habits", blurb: "Build routines that last", labels: ["Movement", "Food & water", "Sleep & rest", "Mindset", "Personal"] },
  { id: "trader", name: "Trader", blurb: "Routine, work and markets", labels: ["Routine work", "Professional work", "Trading", "Exercise", "Miscellaneous"] },
];
export const layoutCategories = (id: string): Category[] => labelled((LAYOUTS.find((layout) => layout.id === id) ?? LAYOUTS[0]).labels);

export const DEFAULT_CATEGORIES: Category[] = layoutCategories("general");

export const DEFAULT_SETTINGS: PlannerSettings = {
  weekStart: "monday",
  theme: "light",
  palette: "amber",
  unlocked: false,
  licenseKey: "",
  layout: "",
};

export const DEFAULT_GOAL_SECTIONS: GoalSection[] = [
  { id: "short-now", kind: "short", label: "Immediate Priorities", order: 1 },
  { id: "short-month", kind: "short", label: "This Month", order: 2 },
  { id: "short-quarter", kind: "short", label: "Next 90 Days", order: 3 },
  { id: "short-skills", kind: "short", label: "Skills & Learning", order: 4 },
  { id: "short-wellbeing", kind: "short", label: "Health & Wellbeing", order: 5 },
  { id: "long-vision", kind: "long", label: "Vision & Purpose", order: 1 },
  { id: "long-career", kind: "long", label: "Career & Finance", order: 2 },
  { id: "long-life", kind: "long", label: "Life & Legacy", order: 3 },
];

export const todayIso = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
};

export const parseIso = (iso: string) => new Date(`${iso}T12:00:00`);

export const isoFromDate = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const addDays = (iso: string, amount: number) => {
  const date = parseIso(iso);
  date.setDate(date.getDate() + amount);
  return isoFromDate(date);
};

export const monthKey = (iso: string) => iso.slice(0, 7);

export const formatLongDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(parseIso(iso));

export const formatShortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(parseIso(iso));

export const formatMonth = (key: string) =>
  new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(parseIso(`${key}-01`));

export const formatMonthShort = (month: number) =>
  new Intl.DateTimeFormat("en-US", { month: "short" }).format(new Date(2024, month, 1));

export const daysInMonth = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month, 0).getDate();
};

export const startOfWeek = (iso: string, weekStart: WeekStart) => {
  const date = parseIso(iso);
  const day = date.getDay();
  const start = weekStart === "monday" ? (day + 6) % 7 : day;
  date.setDate(date.getDate() - start);
  return isoFromDate(date);
};

export const monthDays = (key: string, weekStart: WeekStart) => {
  const first = parseIso(`${key}-01`);
  const offset = weekStart === "monday" ? (first.getDay() + 6) % 7 : first.getDay();
  const total = daysInMonth(key);
  const cells: string[] = [];
  for (let i = 0; i < offset; i += 1) {
    const date = new Date(first);
    date.setDate(1 - offset + i);
    cells.push(isoFromDate(date));
  }
  for (let i = 1; i <= total; i += 1) cells.push(`${key}-${`${i}`.padStart(2, "0")}`);
  while (cells.length % 7 !== 0) {
    const date = parseIso(cells[cells.length - 1]);
    date.setDate(date.getDate() + 1);
    cells.push(isoFromDate(date));
  }
  return cells;
};

export const isCurrentMonth = (iso: string) => monthKey(iso) === monthKey(todayIso());

export const isValidIso = (value: string | undefined) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));

export const isValidMonth = (value: string | undefined) => Boolean(value && /^\d{4}-\d{2}$/.test(value));

export const formatGoalTimestamp = (iso: string) => {
  const date = new Date(iso);
  const day = date.getDate();
  const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  const month = new Intl.DateTimeFormat("en-US", { month: "long" }).format(date);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(date);
  return `${day}${suffix} ${month}, ${time}`;
};
