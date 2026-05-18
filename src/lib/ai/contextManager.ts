import type { Product, InventoryMovement, Sale, Goal, Task } from "../types";
import { getStockDaysRemaining, computeGoalStatus, getDaysUntilDeadline } from "../types";
import { getPlaybookItems } from "../playbook";

// ─── Business Context ─────────────────────────────────────────

export interface TopProduct {
  id: string;
  name: string;
  revenue: number;
  qty: number;
  velocity: number;   // units per day (last 30d)
}

export interface SlowProduct {
  id: string;
  name: string;
  stock: number;
  daysSinceLastSale: number;
}

export interface CriticalStockItem {
  id: string;
  name: string;
  daysLeft: number | null;
  stock: number;
  minStock: number;
  supplier?: string;
}

export interface GoalSummaryItem {
  id: string;
  title: string;
  progress: number;   // 0-100
  status: string;
  category: string;
  daysLeft: number | null;
}

export interface BusinessContext {
  // ── Date ──────────────────────────────────────────────────
  today: string;               // YYYY-MM-DD
  todayLabel: string;          // "Martes 16 de mayo"
  dayOfWeek: number;           // 0=Sun … 6=Sat
  monthProgress: number;       // 0–1 fraction of month elapsed
  daysLeftInMonth: number;

  // ── Sales ──────────────────────────────────────────────────
  todaySalesRevenue: number;
  todaySalesCount: number;
  weekRevenue: number;         // last 7 days
  prevWeekRevenue: number;     // prior 7 days
  monthRevenue: number;        // current calendar month
  lastMonthRevenue: number;
  thirtyDayRevenue: number;
  avgDailyRevenue: number;     // last 30d
  projectedMonthRevenue: number;
  salesGrowthWeekly: number;   // % (negative = drop)
  salesGrowthMonthly: number;
  totalSalesAllTime: number;
  topProducts: TopProduct[];   // top 5 last 30d
  slowProducts: SlowProduct[]; // no sale > 14d + stock > 0
  dayOfWeekRevenue: number[];  // index 0=Sun … 6=Sat totals
  bestDayOfWeek: number | null;// index of best day
  worstDayOfWeek: number | null;

  // ── Inventory ──────────────────────────────────────────────
  totalProducts: number;
  outOfStock: Array<{ id: string; name: string; supplier?: string }>;
  criticalStock: CriticalStockItem[];
  totalStockValue: number;     // sum(stock * costPrice)

  // ── Goals ──────────────────────────────────────────────────
  activeGoals: number;
  goalsOnTrack: number;
  goalsLate: number;
  goalsCritical: number;
  goalsCompleted: number;
  goalsSummary: GoalSummaryItem[];
  monthRevenueGoal: number | null; // first ventas goal with deadline this month

  // ── Tasks ──────────────────────────────────────────────────
  todayTasks: number;
  todayDone: number;
  todayCritical: number;
  overdueTasks: number;
  weekTasks: number;

  // ── Playbook ───────────────────────────────────────────────
  playbookCount: number;
  playbookCategories: string[];

  // ── System ─────────────────────────────────────────────────
  systemScore: number;        // 0–100 composite health
  generatedAt: string;
}

// ─── Days in current month ────────────────────────────────────

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

// ─── Main aggregator ──────────────────────────────────────────

export function buildContext(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[],
  movements: InventoryMovement[],
): BusinessContext {
  const now   = new Date();
  const today = now.toISOString().split("T")[0];
  const dow   = now.getDay();

  // ── Date helpers ──────────────────────────────────────────
  const year   = now.getFullYear();
  const month  = now.getMonth();
  const dayNum = now.getDate();
  const totalDays    = daysInMonth(year, month);
  const monthProgress = (dayNum - 1) / totalDays;
  const daysLeftInMonth = totalDays - dayNum;

  const DAY_ES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const MONTH_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const todayLabel = `${DAY_ES[dow]} ${dayNum} de ${MONTH_ES[month]}`;

  // ── Date boundaries ───────────────────────────────────────
  const d1  = new Date(now); d1.setDate(now.getDate() - 1);
  const d7  = new Date(now); d7.setDate(now.getDate() - 7);
  const d14 = new Date(now); d14.setDate(now.getDate() - 14);
  const d30 = new Date(now); d30.setDate(now.getDate() - 30);

  const monthStart = new Date(year, month, 1);
  const lastMonthStart = new Date(year, month - 1, 1);
  const lastMonthEnd   = new Date(year, month, 0);

  function saleDate(s: Sale) { return new Date(s.date + "T12:00:00"); }

  // ── Revenue windows ───────────────────────────────────────
  const todaySales    = sales.filter((s) => s.date === today);
  const weekSales     = sales.filter((s) => saleDate(s) >= d7);
  const prevWeekSales = sales.filter((s) => { const d = saleDate(s); return d >= d14 && d < d7; });
  const monthSales    = sales.filter((s) => saleDate(s) >= monthStart);
  const lastMonthSales = sales.filter((s) => { const d = saleDate(s); return d >= lastMonthStart && d <= lastMonthEnd; });
  const thirtyDaySales = sales.filter((s) => saleDate(s) >= d30);

  const sum = (arr: Sale[]) => arr.reduce((s, v) => s + v.totalRevenue, 0);
  const todaySalesRevenue  = sum(todaySales);
  const weekRevenue        = sum(weekSales);
  const prevWeekRevenue    = sum(prevWeekSales);
  const monthRevenue       = sum(monthSales);
  const lastMonthRevenue   = sum(lastMonthSales);
  const thirtyDayRevenue   = sum(thirtyDaySales);
  const avgDailyRevenue    = thirtyDayRevenue / 30;
  const projectedMonthRevenue = monthProgress > 0 ? monthRevenue / monthProgress : 0;
  const totalSalesAllTime  = sum(sales);

  const salesGrowthWeekly  = prevWeekRevenue > 0 ? ((weekRevenue - prevWeekRevenue) / prevWeekRevenue) * 100 : 0;
  const salesGrowthMonthly = lastMonthRevenue > 0 ? ((monthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100 : 0;

  // ── Day of week analysis ──────────────────────────────────
  const dayOfWeekRevenue = [0, 0, 0, 0, 0, 0, 0];
  thirtyDaySales.forEach((s) => {
    const d = saleDate(s).getDay();
    dayOfWeekRevenue[d] += s.totalRevenue;
  });
  const maxRev = Math.max(...dayOfWeekRevenue);
  const minRev = Math.min(...dayOfWeekRevenue.filter((v) => v > 0));
  const bestDayOfWeek  = maxRev > 0 ? dayOfWeekRevenue.indexOf(maxRev) : null;
  const worstDayOfWeek = minRev < Infinity && minRev < maxRev
    ? dayOfWeekRevenue.indexOf(minRev) : null;

  // ── Top products (last 30d) ───────────────────────────────
  const productMap: Record<string, TopProduct> = {};
  thirtyDaySales.forEach((s) => {
    if (!productMap[s.productId]) {
      productMap[s.productId] = { id: s.productId, name: s.productName, revenue: 0, qty: 0, velocity: 0 };
    }
    productMap[s.productId].revenue += s.totalRevenue;
    productMap[s.productId].qty     += s.quantity;
  });
  const topProducts = Object.values(productMap)
    .map((p) => ({ ...p, velocity: p.qty / 30 }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // ── Slow products (no sale > 14d, has stock) ─────────────
  const soldIds14 = new Set(sales.filter((s) => saleDate(s) >= d14).map((s) => s.productId));
  const slowProducts: SlowProduct[] = products
    .filter((p) => p.stock > 0 && !soldIds14.has(p.id))
    .map((p) => {
      const lastSale = sales.filter((s) => s.productId === p.id).sort((a, b) => b.date.localeCompare(a.date))[0];
      const daysSince = lastSale
        ? Math.floor((now.getTime() - saleDate(lastSale).getTime()) / 86400000)
        : 999;
      return { id: p.id, name: p.name, stock: p.stock, daysSinceLastSale: daysSince };
    })
    .sort((a, b) => b.daysSinceLastSale - a.daysSinceLastSale)
    .slice(0, 5);

  // ── Inventory ─────────────────────────────────────────────
  const outOfStock = products.filter((p) => p.stock === 0).map((p) => ({
    id: p.id, name: p.name, supplier: p.supplier,
  }));
  const criticalStock: CriticalStockItem[] = products
    .filter((p) => p.stock > 0 && p.stock <= p.minStock)
    .map((p) => ({
      id: p.id, name: p.name,
      daysLeft: getStockDaysRemaining(p, movements),
      stock: p.stock, minStock: p.minStock, supplier: p.supplier,
    }))
    .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));

  const totalStockValue = products.reduce((s, p) => s + (p.stock * (p.costPrice ?? 0)), 0);

  // ── Goals ─────────────────────────────────────────────────
  const goalsSummary: GoalSummaryItem[] = goals.map((g) => {
    const pct = g.targetValue > 0 ? Math.min(100, (g.currentValue / g.targetValue) * 100) : 0;
    return {
      id: g.id, title: g.title,
      progress: Math.round(pct),
      status: computeGoalStatus(g, g.currentValue),
      category: g.category,
      daysLeft: getDaysUntilDeadline(g.deadline),
    };
  });

  const goalsOnTrack  = goalsSummary.filter((g) => g.status === "en_camino").length;
  const goalsLate     = goalsSummary.filter((g) => g.status === "atrasada").length;
  const goalsCritical = goalsSummary.filter((g) => g.status === "critica").length;
  const goalsCompleted = goalsSummary.filter((g) => g.status === "completada").length;
  const activeGoals   = goals.length - goalsCompleted;

  // Find a ventas/revenue goal for this month
  const monthRevenueGoal: number | null = (() => {
    const vGoal = goals.find((g) => g.category === "ventas" && g.targetValue > 0 && !g.deadline ||
      goals.find((g) => g.category === "ventas" && g.targetValue > 0));
    return vGoal?.targetValue ?? null;
  })();

  // ── Tasks ─────────────────────────────────────────────────
  const todayTaskList = tasks.filter((t) => t.date === today && t.status !== "cancelada");
  const todayDone     = todayTaskList.filter((t) => t.status === "completada").length;
  const todayCritical = todayTaskList.filter((t) => (t.priority === "critica" || t.priority === "urgente") && t.status !== "completada").length;
  const overdueTasks  = tasks.filter((t) => t.date < today && t.status !== "completada" && t.status !== "cancelada").length;
  const weekTaskList  = tasks.filter((t) => t.date >= d7.toISOString().split("T")[0] && t.date <= today);

  // ── Playbook ──────────────────────────────────────────────
  const playbookItems = getPlaybookItems();
  const playbookCategories = [...new Set(playbookItems.map((i) => i.category))];

  // ── System score ──────────────────────────────────────────
  let score = 80;
  score -= outOfStock.length * 10;
  score -= criticalStock.length * 5;
  score -= goalsCritical * 8;
  score -= goalsLate * 4;
  score -= Math.min(20, overdueTasks * 2);
  if (salesGrowthWeekly < -20) score -= 10;
  if (salesGrowthWeekly > 10)  score += 5;
  if (goalsOnTrack > 0) score += goalsOnTrack * 3;
  const systemScore = Math.max(0, Math.min(100, Math.round(score)));

  return {
    today, todayLabel, dayOfWeek: dow, monthProgress, daysLeftInMonth,
    todaySalesRevenue, todaySalesCount: todaySales.length,
    weekRevenue, prevWeekRevenue, monthRevenue, lastMonthRevenue,
    thirtyDayRevenue, avgDailyRevenue, projectedMonthRevenue,
    salesGrowthWeekly, salesGrowthMonthly, totalSalesAllTime,
    topProducts, slowProducts, dayOfWeekRevenue, bestDayOfWeek, worstDayOfWeek,
    totalProducts: products.length, outOfStock, criticalStock, totalStockValue,
    activeGoals, goalsOnTrack, goalsLate, goalsCritical, goalsCompleted,
    goalsSummary, monthRevenueGoal,
    todayTasks: todayTaskList.length, todayDone, todayCritical,
    overdueTasks, weekTasks: weekTaskList.length,
    playbookCount: playbookItems.length, playbookCategories,
    systemScore,
    generatedAt: now.toISOString(),
  };
}
