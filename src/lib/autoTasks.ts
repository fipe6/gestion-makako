import type { Product, InventoryMovement, Sale, Goal, Task, TaskCategory, TaskPriority } from "./types";
import { getStockDaysRemaining, computeGoalStatus, getDaysUntilDeadline } from "./types";

// ─── Types ────────────────────────────────────────────────────

export type AutoTaskRuleType =
  | "stock_agotado"
  | "stock_critico"
  | "stock_bajo"
  | "reposicion_prioritaria"
  | "ventas_caida"
  | "sin_ventas"
  | "producto_lento"
  | "meta_atrasada"
  | "meta_sin_progreso"
  | "reels_faltantes"
  | "deuda_tareas";

export interface AutoTaskSuggestion {
  id: string;                  // deterministic: rule:entityId
  ruleType: AutoTaskRuleType;
  title: string;
  description: string;
  reason: string;             // why it was triggered
  category: TaskCategory;
  priority: TaskPriority;
  recommendedDate: string;    // YYYY-MM-DD
  relatedEntityId?: string;
  relatedEntityName?: string;
  goalId?: string;
  estimatedMinutes: number;
  alreadyExists?: boolean;    // true if a similar task already exists
}

// ─── Deduplication key (already exists check) ─────────────────

function taskAlreadyExists(
  tasks: Task[],
  ruleId: string,
  hoursWindow = 48
): boolean {
  const cutoff = new Date();
  cutoff.setHours(cutoff.getHours() - hoursWindow);
  return tasks.some((t) => {
    if (t.sourceAlertId !== ruleId) return false;
    const created = new Date(t.createdAt);
    return created >= cutoff;
  });
}

function today(): string {
  return new Date().toISOString().split("T")[0];
}

function addDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().split("T")[0];
}

// ─── Main generator ───────────────────────────────────────────

export function generateAutoTaskSuggestions(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[],
  movements: InventoryMovement[],
): AutoTaskSuggestion[] {
  const suggestions: AutoTaskSuggestion[] = [];
  const now = new Date();
  const d7  = new Date(now); d7.setDate(now.getDate() - 7);
  const d14 = new Date(now); d14.setDate(now.getDate() - 14);
  const d30 = new Date(now); d30.setDate(now.getDate() - 30);
  const todayStr = today();

  // ── Helper ──────────────────────────────────────────────────
  function push(s: Omit<AutoTaskSuggestion, "alreadyExists">) {
    suggestions.push({
      ...s,
      alreadyExists: taskAlreadyExists(tasks, s.id, 72),
    });
  }

  // ── 1. Productos agotados ────────────────────────────────────
  products.filter((p) => p.stock === 0).forEach((p) => {
    const ruleId = `stock_agotado:${p.id}`;
    push({
      id: ruleId,
      ruleType: "stock_agotado",
      title: `Reponer stock: ${p.name}`,
      description: `${p.name} está agotado. Las ventas de este producto están bloqueadas.`,
      reason: `Stock = 0 unidades`,
      category: "proveedores",
      priority: "critica",
      recommendedDate: todayStr,
      relatedEntityId: p.id,
      relatedEntityName: p.name,
      estimatedMinutes: 30,
    });
  });

  // ── 2. Stock crítico (<= minStock) ───────────────────────────
  products.filter((p) => p.stock > 0 && p.stock <= p.minStock).forEach((p) => {
    const days = getStockDaysRemaining(p, movements);
    const ruleId = `stock_critico:${p.id}`;
    push({
      id: ruleId,
      ruleType: "stock_critico",
      title: `Pedir reposición: ${p.name}`,
      description: days !== null
        ? `Quedan ~${days} días de stock. Lead time estimado: ${p.supplierLeadTime ?? 7} días.`
        : `Stock bajo mínimo: ${p.stock}/${p.minStock} u.`,
      reason: `Stock ≤ mínimo (${p.stock}/${p.minStock} u.)`,
      category: "proveedores",
      priority: "urgente",
      recommendedDate: todayStr,
      relatedEntityId: p.id,
      relatedEntityName: p.name,
      estimatedMinutes: 20,
    });
  });

  // ── 3. Top seller con stock bajo ──────────────────────────────
  const salesMap: Record<string, { qty: number; name: string }> = {};
  sales.filter((s) => new Date(s.date + "T12:00:00") >= d30).forEach((s) => {
    if (!salesMap[s.productId]) salesMap[s.productId] = { qty: 0, name: s.productName };
    salesMap[s.productId].qty += s.quantity;
  });
  const topSeller = Object.entries(salesMap).sort(([, a], [, b]) => b.qty - a.qty)[0];
  if (topSeller) {
    const [pid, pdata] = topSeller;
    const prod = products.find((p) => p.id === pid);
    if (prod && prod.stock > 0 && prod.stock <= prod.minStock * 2) {
      const ruleId = `reposicion_prioritaria:${pid}`;
      push({
        id: ruleId,
        ruleType: "reposicion_prioritaria",
        title: `Reposición prioritaria: ${prod.name}`,
        description: `Tu producto más vendido (${pdata.qty} u. en 30d) está con stock bajo: ${prod.stock} u.`,
        reason: `Mejor rotación del mes + stock ≤ 2× mínimo`,
        category: "proveedores",
        priority: "critica",
        recommendedDate: todayStr,
        relatedEntityId: pid,
        relatedEntityName: prod.name,
        estimatedMinutes: 30,
      });
    }
  }

  // ── 4. Ventas 7d cayeron >20% ────────────────────────────────
  const rev7  = sales.filter((s) => new Date(s.date + "T12:00:00") >= d7).reduce((s, v) => s + v.totalRevenue, 0);
  const revP7 = sales.filter((s) => {
    const d = new Date(s.date + "T12:00:00");
    return d >= d14 && d < d7;
  }).reduce((s, v) => s + v.totalRevenue, 0);

  if (revP7 > 0 && rev7 < revP7 * 0.8) {
    const drop = Math.round(((revP7 - rev7) / revP7) * 100);
    push({
      id: "ventas_caida:global",
      ruleType: "ventas_caida",
      title: `Activar estrategia comercial (ventas -${drop}%)`,
      description: `Las ventas de esta semana ($${rev7.toLocaleString()}) cayeron ${drop}% vs. la semana anterior.`,
      reason: `Caída de ventas > 20% semana a semana`,
      category: "marketing",
      priority: drop > 40 ? "critica" : "urgente",
      recommendedDate: todayStr,
      estimatedMinutes: 60,
    });
  }

  // ── 5. Sin ventas en 3+ días ─────────────────────────────────
  if (sales.length > 0) {
    const lastSale = sales[0];
    const daysSince = Math.floor((now.getTime() - new Date(lastSale.date + "T12:00:00").getTime()) / 86400000);
    if (daysSince >= 3) {
      push({
        id: "sin_ventas:global",
        ruleType: "sin_ventas",
        title: `${daysSince} días sin ventas — revisar canal`,
        description: `La última venta fue el ${lastSale.date}. Verificar si hay ventas sin registrar o problema en el canal.`,
        reason: `Sin actividad de ventas por ${daysSince} días`,
        category: "ventas",
        priority: daysSince >= 7 ? "critica" : "urgente",
        recommendedDate: todayStr,
        estimatedMinutes: 30,
      });
    }
  }

  // ── 6. Productos sin movimiento 14d (liquidación) ─────────────
  const soldIds14 = new Set(sales.filter((s) => new Date(s.date + "T12:00:00") >= d14).map((s) => s.productId));
  const deadStock = products.filter((p) => p.stock > p.minStock * 2 && !soldIds14.has(p.id));
  if (deadStock.length > 0) {
    const worst = deadStock.sort((a, b) => b.stock - a.stock)[0];
    push({
      id: `producto_lento:${worst.id}`,
      ruleType: "producto_lento",
      title: `Promover producto estancado: ${worst.name}`,
      description: `${deadStock.length} producto${deadStock.length > 1 ? "s" : ""} sin ventas en 14 días. ${worst.name} tiene ${worst.stock} u. sin mover.`,
      reason: `Sin movimiento por 14+ días con stock > 2× mínimo`,
      category: "marketing",
      priority: "importante",
      recommendedDate: addDays(1),
      relatedEntityId: worst.id,
      relatedEntityName: worst.name,
      estimatedMinutes: 45,
    });
  }

  // ── 7. Metas atrasadas ────────────────────────────────────────
  goals
    .filter((g) => {
      const status = computeGoalStatus(g, g.currentValue);
      return status === "atrasada" || status === "critica";
    })
    .slice(0, 3)
    .forEach((g) => {
      const ruleId = `meta_atrasada:${g.id}`;
      push({
        id: ruleId,
        ruleType: "meta_atrasada",
        title: `Revisión urgente de meta: ${g.title}`,
        description: `La meta "${g.title}" está atrasada. ${g.targetValue > 0 ? `Progreso: ${Math.round((g.currentValue / g.targetValue) * 100)}%` : "Sin progreso registrado"}.`,
        reason: `Meta con status crítico o atrasado`,
        category: "operaciones",
        priority: "urgente",
        recommendedDate: todayStr,
        relatedEntityId: g.id,
        relatedEntityName: g.title,
        goalId: g.id,
        estimatedMinutes: 45,
      });
    });

  // ── 8. Meta sin progreso con tiempo transcurrido ──────────────
  goals.forEach((g) => {
    if (g.targetValue <= 0 || !g.deadline) return;
    const daysLeft = getDaysUntilDeadline(g.deadline);
    if (daysLeft === null) return;
    const totalDays = Math.ceil((new Date(g.deadline + "T12:00:00").getTime() - new Date(g.createdAt).getTime()) / 86400000);
    const elapsedPct = totalDays > 0 ? Math.max(0, 1 - daysLeft / totalDays) * 100 : 0;
    const progress = g.targetValue > 0 ? (g.currentValue / g.targetValue) * 100 : 0;
    if (progress < 10 && elapsedPct > 50) {
      const ruleId = `meta_sin_progreso:${g.id}`;
      push({
        id: ruleId,
        ruleType: "meta_sin_progreso",
        title: `Activar meta parada: ${g.title}`,
        description: `${elapsedPct.toFixed(0)}% del tiempo transcurrido con ${progress.toFixed(0)}% de avance. Quedan ${daysLeft} días.`,
        reason: `Tiempo > 50% transcurrido con avance < 10%`,
        category: "operaciones",
        priority: "importante",
        recommendedDate: todayStr,
        relatedEntityId: g.id,
        relatedEntityName: g.title,
        goalId: g.id,
        estimatedMinutes: 30,
      });
    }
  });

  // ── 9. Meta de contenido — reels faltantes ────────────────────
  const contentGoal = goals.find((g) => g.category === "contenido" && g.status !== "completada");
  if (contentGoal && contentGoal.targetValue > 0) {
    const pct = (contentGoal.currentValue / contentGoal.targetValue) * 100;
    if (pct < 50) {
      const remaining = contentGoal.targetValue - contentGoal.currentValue;
      push({
        id: `reels_faltantes:${contentGoal.id}`,
        ruleType: "reels_faltantes",
        title: `Grabar ${remaining > 1 ? remaining + " reels" : "reel"} esta semana`,
        description: `Meta de contenido al ${pct.toFixed(0)}%: faltan ${remaining} ${contentGoal.unit} para llegar a ${contentGoal.targetValue}.`,
        reason: `Meta de contenido < 50% de avance`,
        category: "contenido",
        priority: "importante",
        recommendedDate: addDays(1),
        relatedEntityId: contentGoal.id,
        relatedEntityName: contentGoal.title,
        goalId: contentGoal.id,
        estimatedMinutes: 120,
      });
    }
  }

  // ── 10. Deuda de tareas vencidas ──────────────────────────────
  const overdueTasks = tasks.filter(
    (t) => t.date < todayStr && t.status !== "completada" && t.status !== "cancelada"
  );
  if (overdueTasks.length >= 5) {
    push({
      id: "deuda_tareas:global",
      ruleType: "deuda_tareas",
      title: `Limpiar agenda: ${overdueTasks.length} tareas vencidas`,
      description: `Hay ${overdueTasks.length} tareas vencidas acumuladas. Revisarlas libera capacidad mental y operativa.`,
      reason: `Más de 5 tareas vencidas sin completar`,
      category: "operaciones",
      priority: overdueTasks.length >= 10 ? "urgente" : "importante",
      recommendedDate: todayStr,
      estimatedMinutes: 30,
    });
  }

  // ── Sort by priority ──────────────────────────────────────────
  const ORDER: Record<TaskPriority, number> = { critica: 0, urgente: 1, importante: 2, normal: 3 };
  return suggestions.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
}

// ─── Rule descriptions (for UI display) ───────────────────────

export const RULE_DESCRIPTIONS: Record<AutoTaskRuleType, { icon: string; label: string; description: string }> = {
  stock_agotado:        { icon: "🔴", label: "Stock agotado", description: "Producto sin stock → crear tarea de reposición urgente" },
  stock_critico:        { icon: "⚠️", label: "Stock crítico", description: "Stock ≤ mínimo → crear tarea de pedido a proveedor" },
  stock_bajo:           { icon: "📦", label: "Stock bajo", description: "Stock en 7-14 días → planificar reposición" },
  reposicion_prioritaria:{ icon: "⭐", label: "Top seller bajo stock", description: "Producto más vendido sin stock → reposición prioritaria" },
  ventas_caida:         { icon: "📉", label: "Caída de ventas", description: "Ventas semanales -20% → crear tarea de acción comercial" },
  sin_ventas:           { icon: "💤", label: "Sin ventas recientes", description: "3+ días sin registrar → revisar canal de ventas" },
  producto_lento:       { icon: "🐌", label: "Producto sin movimiento", description: "14+ días sin vender → crear tarea de promoción" },
  meta_atrasada:        { icon: "🎯", label: "Meta atrasada", description: "Meta con status crítico → revisión y plan de recuperación" },
  meta_sin_progreso:    { icon: "🚧", label: "Meta sin progreso", description: "50%+ tiempo transcurrido con <10% avance → activar meta" },
  reels_faltantes:      { icon: "🎬", label: "Reels faltantes", description: "Meta de contenido <50% → crear tarea de grabación" },
  deuda_tareas:         { icon: "📋", label: "Deuda de tareas", description: "5+ tareas vencidas → revisión y limpieza de agenda" },
};
