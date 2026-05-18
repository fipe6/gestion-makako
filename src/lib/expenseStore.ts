const LS_KEY = "makako-expenses-v1";

export type ExpenseCategory =
  | "alquiler" | "servicios" | "marketing" | "logistica" | "personal" | "impuestos" | "otros";

export interface Expense {
  id: string;
  description: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
  recurring: boolean;
  notes: string;
  createdAt: string;
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  alquiler:   "Alquiler / Local",
  servicios:  "Servicios",
  marketing:  "Marketing / Ads",
  logistica:  "Logística",
  personal:   "Personal / Sueldos",
  impuestos:  "Impuestos",
  otros:      "Otros",
};

export const EXPENSE_CATEGORY_ICONS: Record<ExpenseCategory, string> = {
  alquiler:  "🏢",
  servicios: "💡",
  marketing: "📣",
  logistica: "🚚",
  personal:  "👤",
  impuestos: "📋",
  otros:     "📎",
};

function load(): Expense[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); }
  catch { return []; }
}

function save(list: Expense[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(list));
}

export function getExpenses(): Expense[] {
  return load();
}

export function addExpense(data: Omit<Expense, "id" | "createdAt">): Expense {
  const expense: Expense = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  const list = [expense, ...load()];
  save(list);
  return expense;
}

export function updateExpense(id: string, data: Partial<Omit<Expense, "id" | "createdAt">>): void {
  save(load().map((e) => e.id === id ? { ...e, ...data } : e));
}

export function deleteExpense(id: string): void {
  save(load().filter((e) => e.id !== id));
}

export function getExpensesForMonth(year: number, month: number): Expense[] {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return load().filter((e) => e.date.startsWith(prefix));
}
