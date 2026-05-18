import type { Product, InventoryMovement, Sale, Goal, Task } from "./types";
import { getStockDaysRemaining, getDaysUntilDeadline, computeGoalStatus } from "./types";

// ─── Types ────────────────────────────────────────────────────

export type PriorityActionType =
  | "stock" | "ventas" | "metas" | "tareas" | "contenido" | "financiero";

export interface PriorityAction {
  id: string;
  title: string;
  reason: string;
  detail: string;
  impactScore: number;    // 0–100: how much this affects revenue/goals
  urgencyScore: number;   // 0–100: how time-sensitive it is
  compositeScore: number; // weighted: (impact * 0.4) + (urgency * 0.6)
  type: PriorityActionType;
  actionHref: string;
  icon: string;
  canWait: boolean;       // if true, can be done later today
}

// ─── Engine ───────────────────────────────────────────────────

export function computePriorityActions(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[],
  movements: InventoryMovement[],
): PriorityAction[] {
  const actions: PriorityAction[] = [];
  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const d7  = new Date(now); d7.setDate(now.getDate() - 7);
  const d14 = new Date(now); d14.setDate(now.getDate() - 14);
  const d30 = new Date(now); d30.setDate(now.getDate() - 30);

  function push(a: PriorityAction) {
    actions.push({
      ...a,
      compositeScore: Math.round(a.impactScore * 0.4 + a.urgencyScore * 0.6),
    });
  }

  // ── 1. Productos agotados ────────────────────────────────────
  const outOfStock = products.filter((p) => p.stock === 0);
  if (outOfStock.length > 0) {
    const names = outOfStock.slice(0, 2).map((p) => p.name).join(", ");
    push({
      id: "stock-agotado",
      title: `Reponer ${outOfStock.length} producto${outOfStock.length > 1 ? "s" : ""} agotado${outOfStock.length > 1 ? "s" : ""}`,
      reason: "Ventas bloqueadas en productos sin stock",
      detail: `${names}${outOfStock.length > 2 ? ` y ${outOfStock.length - 2} más` : ""}`,
      impactScore: 95,
      urgencyScore: 100,
      type: "stock",
      actionHref: "/products",
      icon: "🔴",
      canWait: false,
    });
  }

  // ── 2. Stock crítico ─────────────────────────────────────────
  const criticalStock = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
  if (criticalStock.length > 0) {
    const worstDays = criticalStock
      .map((p) => ({ p, d: getStockDaysRemaining(p, movements) }))
      .sort((a, b) => (a.d ?? 999) - (b.d ?? 999))[0];
    push({
      id: "stock-critico",
      title: `Pedir reposición urgente`,
      reason: `${criticalStock.length} producto${criticalStock.length > 1 ? "s" : ""} en stock crítico`,
      detail: worstDays.d !== null ? `${worstDays.p.name}: ~${worstDays.d} días de stock` : `${worstDays.p.name}: bajo mínimo`,
      impactScore: 80,
      urgencyScore: 90,
      type: "stock",
      actionHref: "/products",
      icon: "⚠️",
      canWait: false,
    });
  }

  // ── 3. Ventas semana caída ────────────────────────────────────
  const rev7 = sales.filter((s) => new Date(s.date + "T12:00:00") >= d7).reduce((s, v) => s + v.totalRevenue, 0);
  const revP7 = sales.filter((s) => {
    const d = new Date(s.date + "T12:00:00");
    return d >= d14 && d < d7;
  }).reduce((s, v) => s + v.totalRevenue, 0);

  if (revP7 > 0 && rev7 < revP7 * 0.8) {
    const drop = Math.round(((revP7 - rev7) / revP7) * 100);
    push({
      id: "ventas-caida",
      title: "Activar estrategia de ventas",
      reason: `Ventas cayeron ${drop}% esta semana`,
      detail: `$${rev7.toLocaleString()} vs. $${revP7.toLocaleString()} semana anterior`,
      impactScore: 85,
      urgencyScore: 75,
      type: "ventas",
      actionHref: "/insights",
      icon: "📉",
      canWait: false,
    });
  }

  // ── 4. Sin ventas 3d+ ────────────────────────────────────────
  if (sales.length > 0) {
    const daysSince = Math.floor((now.getTime() - new Date(sales[0].date + "T12:00:00").getTime()) / 86400000);
    if (daysSince >= 3) {
      push({
        id: "sin-ventas",
        title: `Verificar canal de ventas`,
        reason: `${daysSince} días sin registrar ventas`,
        detail: `Última venta: ${sales[0].date}`,
        impactScore: 90,
        urgencyScore: 80,
        type: "ventas",
        actionHref: "/sales",
        icon: "💤",
        canWait: false,
      });
    }
  }

  // ── 5. Metas atrasadas ────────────────────────────────────────
  const lateGoals = goals.filter((g) => {
    const s = computeGoalStatus(g, g.currentValue);
    return s === "atrasada" || s === "critica";
  });
  if (lateGoals.length > 0) {
    push({
      id: "metas-atrasadas",
      title: `Revisar ${lateGoals.length} meta${lateGoals.length > 1 ? "s" : ""} atrasada${lateGoals.length > 1 ? "s" : ""}`,
      reason: "Metas con deadline vencido o status crítico",
      detail: lateGoals.slice(0, 2).map((g) => g.title).join(", "),
      impactScore: 70,
      urgencyScore: 85,
      type: "metas",
      actionHref: "/goals",
      icon: "🎯",
      canWait: false,
    });
  }

  // ── 6. Tareas críticas de hoy ─────────────────────────────────
  const criticalToday = tasks.filter(
    (t) => t.date === todayStr && (t.priority === "critica" || t.priority === "urgente")
      && t.status !== "completada" && t.status !== "cancelada"
  );
  if (criticalToday.length > 0) {
    push({
      id: "tareas-criticas-hoy",
      title: `Completar ${criticalToday.length} tarea${criticalToday.length > 1 ? "s" : ""} urgente${criticalToday.length > 1 ? "s" : ""}`,
      reason: "Tareas críticas del día sin completar",
      detail: criticalToday.slice(0, 2).map((t) => t.title).join(", "),
      impactScore: 60,
      urgencyScore: 95,
      type: "tareas",
      actionHref: "/tasks",
      icon: "⚡",
      canWait: false,
    });
  }

  // ── 7. Tareas vencidas acumuladas ─────────────────────────────
  const overdueTasks = tasks.filter(
    (t) => t.date < todayStr && t.status !== "completada" && t.status !== "cancelada"
  );
  if (overdueTasks.length >= 5) {
    push({
      id: "tareas-vencidas",
      title: `Limpiar ${overdueTasks.length} tareas vencidas`,
      reason: "Deuda de tareas acumuladas genera fricción",
      detail: "Revisar, completar o cancelar tareas vencidas",
      impactScore: 40,
      urgencyScore: 50,
      type: "tareas",
      actionHref: "/tasks",
      icon: "📋",
      canWait: true,
    });
  }

  // ── 8. Contenido / reels faltantes ────────────────────────────
  const contentGoal = goals.find((g) => g.category === "contenido" && g.status !== "completada");
  if (contentGoal && contentGoal.targetValue > 0) {
    const pct = (contentGoal.currentValue / contentGoal.targetValue) * 100;
    if (pct < 50) {
      push({
        id: "contenido-faltante",
        title: "Grabar contenido pendiente",
        reason: `Meta de contenido al ${pct.toFixed(0)}%`,
        detail: `Faltan ${contentGoal.targetValue - contentGoal.currentValue} ${contentGoal.unit}`,
        impactScore: 55,
        urgencyScore: 60,
        type: "contenido",
        actionHref: "/goals",
        icon: "🎬",
        canWait: true,
      });
    }
  }

  // ── 9. Producto lento — oportunidad de liquidación ────────────
  const soldIds14 = new Set(sales.filter((s) => new Date(s.date + "T12:00:00") >= d14).map((s) => s.productId));
  const deadStockItems = products.filter((p) => p.stock > p.minStock * 2 && !soldIds14.has(p.id));
  if (deadStockItems.length > 0) {
    push({
      id: "dead-stock",
      title: "Promover productos sin movimiento",
      reason: `${deadStockItems.length} producto${deadStockItems.length > 1 ? "s" : ""} sin vender en 14 días`,
      detail: deadStockItems.slice(0, 2).map((p) => p.name).join(", "),
      impactScore: 50,
      urgencyScore: 45,
      type: "stock",
      actionHref: "/kpis",
      icon: "🐌",
      canWait: true,
    });
  }

  // ── Sort by composite score ──────────────────────────────────
  return actions.sort((a, b) => b.compositeScore - a.compositeScore).slice(0, 8);
}

// ─── Urgency label ────────────────────────────────────────────
export function getUrgencyLabel(score: number): string {
  if (score >= 90) return "Ahora";
  if (score >= 75) return "Hoy";
  if (score >= 50) return "Esta semana";
  return "Cuando puedas";
}

export function getUrgencyColor(score: number): string {
  if (score >= 90) return "text-red-400";
  if (score >= 75) return "text-amber-400";
  if (score >= 50) return "text-blue-400";
  return "text-slate-400";
}
