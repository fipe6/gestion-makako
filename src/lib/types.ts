export interface Product {
  id: string;
  name: string;
  category: string;
  brand: string;
  flavor: string;
  description?: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStock: number;
  supplier: string;
  supplierLeadTime: number;
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export type MovementType = "entrada" | "salida" | "venta" | "merma";

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  type: MovementType;
  quantity: number;
  notes: string;
  date: string;
  createdAt: string;
}

export type TransitStatus = "en_camino" | "recibido" | "cancelado";

export interface TransitOrder {
  id: string;
  productId: string | null;
  productName: string;
  supplier: string;
  quantity: number;
  estimatedArrival: string;
  status: TransitStatus;
  notes: string;
  createdAt: string;
}

export type PaymentMethod = "efectivo" | "transferencia" | "mercadopago" | "debito" | "credito";

export interface Sale {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  salePrice: number;
  costPrice: number;
  totalRevenue: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  date: string;
  createdAt: string;
}

// ── Goals ────────────────────────────────────────────────────

export type GoalCategory =
  | "ventas" | "contenido" | "inventario" | "disciplina"
  | "salud" | "universidad" | "mma";

export type GoalStatus = "pendiente" | "en_progreso" | "completada" | "atrasada" | "critica";
export type GoalPriority = "alta" | "media" | "baja";

export interface Goal {
  id: string;
  title: string;
  category: GoalCategory;
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline: string;
  priority: GoalPriority;
  status: GoalStatus;
  autoTrack: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  ventas: "Ventas", contenido: "Contenido", inventario: "Inventario",
  disciplina: "Disciplina", salud: "Salud", universidad: "Universidad", mma: "MMA",
};

export const GOAL_CATEGORY_ICONS: Record<GoalCategory, string> = {
  ventas: "💰", contenido: "📱", inventario: "📦",
  disciplina: "🔥", salud: "💪", universidad: "🎓", mma: "🥊",
};

export const GOAL_CATEGORY_COLORS: Record<GoalCategory, string> = {
  ventas: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  contenido: "text-purple-400 bg-purple-500/10 border-purple-500/20",
  inventario: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  disciplina: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  salud: "text-pink-400 bg-pink-500/10 border-pink-500/20",
  universidad: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
  mma: "text-red-400 bg-red-500/10 border-red-500/20",
};

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  pendiente: "Pendiente", en_progreso: "En progreso", completada: "Completada",
  atrasada: "Atrasada", critica: "Crítica",
};

export const GOAL_STATUS_COLORS: Record<GoalStatus, string> = {
  pendiente: "text-slate-400 bg-slate-500/10 border-slate-500/20",
  en_progreso: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  completada: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  atrasada: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  critica: "text-red-400 bg-red-500/10 border-red-500/20",
};

export const GOAL_PRIORITY_LABELS: Record<GoalPriority, string> = {
  alta: "Alta", media: "Media", baja: "Baja",
};

export const GOAL_PRIORITY_COLORS: Record<GoalPriority, string> = {
  alta: "bg-red-400", media: "bg-amber-400", baja: "bg-slate-500",
};

export function computeGoalProgress(goal: Goal): number {
  if (goal.targetValue <= 0) return 0;
  return Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
}

export function computeGoalStatus(goal: Goal, overrideCurrentValue?: number): GoalStatus {
  const current = overrideCurrentValue ?? goal.currentValue;
  const progress = goal.targetValue > 0 ? (current / goal.targetValue) * 100 : 0;
  if (progress >= 100) return "completada";
  if (!goal.deadline) return progress > 0 ? "en_progreso" : "pendiente";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const deadline = new Date(goal.deadline + "T00:00:00");
  const daysLeft = Math.ceil((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) return "atrasada";
  if (daysLeft <= 3 && progress < 70) return "critica";
  if (progress > 0) return "en_progreso";
  return "pendiente";
}

export function getDaysUntilDeadline(deadline: string): number | null {
  if (!deadline) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(deadline + "T00:00:00");
  return Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

// ── Tasks ────────────────────────────────────────────────────

export type TaskPriority = "normal" | "importante" | "urgente" | "critica";
export type TaskStatus = "pendiente" | "en_progreso" | "completada" | "cancelada";
export type TaskCategory =
  | "ventas" | "contenido" | "inventario" | "disciplina"
  | "salud" | "universidad" | "mma" | "operaciones"
  | "marketing" | "proveedores" | "personal";
export type TaskOrigin = "manual" | "automatico";

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  category: TaskCategory;
  date: string;        // YYYY-MM-DD
  time: string;        // HH:mm (optional, for calendar)
  estimatedMinutes: number; // duration for Google Calendar
  status: TaskStatus;
  origin: TaskOrigin;
  sourceAlertId: string;
  sourceAlertType: string;
  calendarEventId: string;
  calendarSynced: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  normal: "Normal", importante: "Importante", urgente: "Urgente", critica: "Crítica",
};

export const TASK_PRIORITY_COLORS: Record<TaskPriority, string> = {
  normal: "text-slate-400 bg-slate-500/10 border-slate-500/20",
  importante: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  urgente: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  critica: "text-red-400 bg-red-500/10 border-red-500/20",
};

export const TASK_PRIORITY_DOT: Record<TaskPriority, string> = {
  normal: "bg-slate-500", importante: "bg-blue-400",
  urgente: "bg-amber-400", critica: "bg-red-400",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pendiente: "Pendiente", en_progreso: "En progreso",
  completada: "Completada", cancelada: "Cancelada",
};

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  ventas: "Ventas", contenido: "Contenido", inventario: "Inventario",
  disciplina: "Disciplina", salud: "Salud", universidad: "Universidad",
  mma: "MMA", operaciones: "Operaciones",
  marketing: "Marketing", proveedores: "Proveedores", personal: "Personal",
};

export const TASK_CATEGORY_ICONS: Record<TaskCategory, string> = {
  ventas: "💰", contenido: "📱", inventario: "📦",
  disciplina: "🔥", salud: "💪", universidad: "🎓",
  mma: "🥊", operaciones: "⚙️",
  marketing: "📣", proveedores: "🚚", personal: "👤",
};

export function formatEstimatedTime(minutes: number): string {
  if (minutes < 60) return `${minutes}min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

// ── Stock helpers ─────────────────────────────────────────────

export type StockAlert = "rojo" | "amarillo" | "verde";

export function getStockDaysRemaining(product: Product, movements: InventoryMovement[]): number | null {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const recentSales = movements.filter(
    (m) => m.productId === product.id &&
      (m.type === "venta" || m.type === "salida") &&
      new Date(m.date) >= thirtyDaysAgo
  );
  const totalSold = recentSales.reduce((sum, m) => sum + m.quantity, 0);
  const dailyAvg = totalSold / 30;
  if (dailyAvg <= 0) return null;
  return Math.floor(product.stock / dailyAvg);
}

export function getStockAlert(daysRemaining: number | null): StockAlert {
  if (daysRemaining === null) return "verde";
  if (daysRemaining < 7) return "rojo";
  if (daysRemaining < 14) return "amarillo";
  return "verde";
}
