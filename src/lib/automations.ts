import type { Product, InventoryMovement, Sale, Goal } from "./types";
import { getStockDaysRemaining, computeGoalStatus, getDaysUntilDeadline } from "./types";

// ─── Types ────────────────────────────────────────────────────
export type AutomationType =
  | "producto_agotado"
  | "stock_critico"
  | "stock_bajo"
  | "ventas_bajas"
  | "meta_atrasada"
  | "meta_critica"
  | "ritmo_insuficiente"
  | "sin_ventas_recientes"
  | "meta_en_riesgo";

export type AutomationPriority = "normal" | "importante" | "urgente" | "critica";
export type AutomationStatus = "activa" | "resuelta" | "ignorada";

export interface GeneratedAlert {
  id: string;
  type: AutomationType;
  priority: AutomationPriority;
  title: string;
  description: string;
  suggestedAction: string;
  relatedEntityId?: string;
  relatedEntityName?: string;
  // Future integrations (prepared but not yet active)
  calendarReady: boolean;
  whatsappReady: boolean;
  calendarEventId?: string;
  whatsappSent?: boolean;
  metadata: Record<string, unknown>;
  generatedAt: string;
}

export const PRIORITY_LABELS: Record<AutomationPriority, string> = {
  normal: "Normal",
  importante: "Importante",
  urgente: "Urgente",
  critica: "Crítica",
};

export const PRIORITY_COLORS: Record<AutomationPriority, string> = {
  normal: "text-slate-400 bg-slate-500/10 border-slate-500/20",
  importante: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  urgente: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  critica: "text-red-400 bg-red-500/10 border-red-500/20",
};

export const PRIORITY_BORDER: Record<AutomationPriority, string> = {
  normal: "border-border",
  importante: "border-blue-500/20",
  urgente: "border-amber-500/30",
  critica: "border-red-500/30 bg-red-500/3",
};

export const PRIORITY_ORDER: Record<AutomationPriority, number> = {
  critica: 0,
  urgente: 1,
  importante: 2,
  normal: 3,
};

export const TYPE_ICONS: Record<AutomationType, string> = {
  producto_agotado: "🔴",
  stock_critico: "⚠️",
  stock_bajo: "📦",
  ventas_bajas: "📉",
  meta_atrasada: "🎯",
  meta_critica: "🚨",
  ritmo_insuficiente: "⏱️",
  sin_ventas_recientes: "💤",
  meta_en_riesgo: "⚡",
};

// ─── Dismissed state (localStorage) ──────────────────────────
const DISMISSED_KEY = "makako-dismissed-alerts-v1";

export function getDismissedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    if (raw) return new Set(JSON.parse(raw));
  } catch { /* ignore */ }
  return new Set();
}

export function dismissAlert(id: string) {
  const ids = getDismissedIds();
  ids.add(id);
  localStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids]));
}

export function resolveAlert(id: string) {
  dismissAlert(id);
}

export function clearDismissed() {
  localStorage.removeItem(DISMISSED_KEY);
}

// ─── Engine ───────────────────────────────────────────────────
export function generateAlerts(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  movements: InventoryMovement[],
): GeneratedAlert[] {
  const alerts: GeneratedAlert[] = [];
  const now = new Date();
  const nowStr = now.toISOString();

  // Helper
  function makeId(type: AutomationType, entityId?: string) {
    return `${type}:${entityId ?? "global"}`;
  }

  // ── 1. Productos agotados ──────────────────────────────────
  products.filter((p) => p.stock === 0).forEach((p) => {
    alerts.push({
      id: makeId("producto_agotado", p.id),
      type: "producto_agotado",
      priority: "critica",
      title: `${p.name} — Agotado`,
      description: `El producto quedó sin stock. Las ventas están bloqueadas.`,
      suggestedAction: p.supplier
        ? `Contactar a ${p.supplier} para reponer stock urgentemente`
        : "Reponer stock o marcar como descontinuado",
      relatedEntityId: p.id,
      relatedEntityName: p.name,
      calendarReady: true,
      whatsappReady: true,
      metadata: { productId: p.id, supplier: p.supplier, minStock: p.minStock },
      generatedAt: nowStr,
    });
  });

  // ── 2. Stock crítico (<= minStock, días < 7) ───────────────
  products.filter((p) => p.stock > 0 && p.stock <= p.minStock).forEach((p) => {
    const days = getStockDaysRemaining(p, movements);
    const isCritical = days !== null && days < 7;
    alerts.push({
      id: makeId("stock_critico", p.id),
      type: "stock_critico",
      priority: isCritical ? "urgente" : "importante",
      title: `${p.name} — Stock crítico`,
      description: days !== null
        ? `Quedan aprox. ${days} días de stock (${p.stock} u. disponibles)`
        : `Stock bajo el mínimo: ${p.stock} u. (mín: ${p.minStock})`,
      suggestedAction: p.supplier
        ? `Ordenar reposición a ${p.supplier} — Lead time: ${p.supplierLeadTime} días`
        : "Crear pedido de reposición",
      relatedEntityId: p.id,
      relatedEntityName: p.name,
      calendarReady: true,
      whatsappReady: true,
      metadata: { productId: p.id, stock: p.stock, minStock: p.minStock, daysLeft: days, supplier: p.supplier },
      generatedAt: nowStr,
    });
  });

  // ── 3. Stock bajo (días 7–14) ──────────────────────────────
  products
    .filter((p) => p.stock > p.minStock)
    .forEach((p) => {
      const days = getStockDaysRemaining(p, movements);
      if (days !== null && days >= 7 && days < 14) {
        alerts.push({
          id: makeId("stock_bajo", p.id),
          type: "stock_bajo",
          priority: "importante",
          title: `${p.name} — Stock próximo a agotarse`,
          description: `Estimado: ${days} días de stock restante a ritmo actual`,
          suggestedAction: `Planificar reposición en los próximos ${Math.max(1, days - p.supplierLeadTime)} días`,
          relatedEntityId: p.id,
          relatedEntityName: p.name,
          calendarReady: true,
          whatsappReady: false,
          metadata: { productId: p.id, daysLeft: days },
          generatedAt: nowStr,
        });
      }
    });

  // ── 4. Ventas bajas (caída > 20% vs semana anterior) ───────
  const last7 = new Date(now); last7.setDate(now.getDate() - 7);
  const prev7 = new Date(now); prev7.setDate(now.getDate() - 14);
  const salesLast7 = sales
    .filter((s) => new Date(s.date + "T12:00:00") >= last7)
    .reduce((sum, s) => sum + s.totalRevenue, 0);
  const salesPrev7 = sales
    .filter((s) => {
      const d = new Date(s.date + "T12:00:00");
      return d >= prev7 && d < last7;
    })
    .reduce((sum, s) => sum + s.totalRevenue, 0);

  if (salesPrev7 > 0 && salesLast7 < salesPrev7 * 0.8) {
    const drop = Math.round(((salesPrev7 - salesLast7) / salesPrev7) * 100);
    alerts.push({
      id: makeId("ventas_bajas"),
      type: "ventas_bajas",
      priority: drop > 40 ? "urgente" : "importante",
      title: `Ventas bajaron ${drop}% esta semana`,
      description: `Últimos 7 días: $${salesLast7.toLocaleString()} vs semana anterior: $${salesPrev7.toLocaleString()}`,
      suggestedAction: "Grabar reel de oferta o promoción · Activar campaña en redes",
      calendarReady: true,
      whatsappReady: true,
      metadata: { salesLast7, salesPrev7, dropPercent: drop },
      generatedAt: nowStr,
    });
  }

  // ── 5. Sin ventas recientes (3+ días) ─────────────────────
  if (sales.length > 0) {
    const lastSaleDate = new Date(sales[0].date + "T12:00:00");
    const daysSinceLastSale = Math.floor((now.getTime() - lastSaleDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceLastSale >= 3) {
      alerts.push({
        id: makeId("sin_ventas_recientes"),
        type: "sin_ventas_recientes",
        priority: daysSinceLastSale >= 7 ? "urgente" : "importante",
        title: `${daysSinceLastSale} días sin registrar ventas`,
        description: `Última venta: ${lastSaleDate.toLocaleDateString("es-AR")}. Verificá si hay ventas sin registrar.`,
        suggestedAction: "Registrar ventas pendientes o activar estrategia de captación",
        calendarReady: false,
        whatsappReady: true,
        metadata: { daysSince: daysSinceLastSale, lastSaleDate: sales[0].date },
        generatedAt: nowStr,
      });
    }
  }

  // ── 6. Metas atrasadas / críticas ─────────────────────────
  goals.forEach((g) => {
    const liveStatus = computeGoalStatus(g);
    const days = getDaysUntilDeadline(g.deadline);

    if (liveStatus === "atrasada") {
      alerts.push({
        id: makeId("meta_atrasada", g.id),
        type: "meta_atrasada",
        priority: "urgente",
        title: `Meta atrasada: ${g.title}`,
        description: `Venció hace ${Math.abs(days ?? 0)} días · Progreso: ${g.targetValue > 0 ? Math.round((g.currentValue / g.targetValue) * 100) : 0}%`,
        suggestedAction: "Revisar y ajustar el plan de acción · Actualizar deadline si aplica",
        relatedEntityId: g.id,
        relatedEntityName: g.title,
        calendarReady: true,
        whatsappReady: false,
        metadata: { goalId: g.id, category: g.category, progress: g.currentValue, target: g.targetValue },
        generatedAt: nowStr,
      });
    } else if (liveStatus === "critica") {
      alerts.push({
        id: makeId("meta_critica", g.id),
        type: "meta_critica",
        priority: "critica",
        title: `Meta crítica: ${g.title}`,
        description: `Vence en ${days} día${days === 1 ? "" : "s"} con ${g.targetValue > 0 ? Math.round((g.currentValue / g.targetValue) * 100) : 0}% de progreso`,
        suggestedAction: "Acción inmediata requerida — reorganizar agenda hoy",
        relatedEntityId: g.id,
        relatedEntityName: g.title,
        calendarReady: true,
        whatsappReady: true,
        metadata: { goalId: g.id, daysLeft: days, category: g.category },
        generatedAt: nowStr,
      });
    }
  });

  // ── 7. Ritmo insuficiente para metas de ventas ─────────────
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthSalesRevenue = sales
    .filter((s) => new Date(s.date + "T12:00:00") >= monthStart)
    .reduce((sum, s) => sum + s.totalRevenue, 0);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  const monthProgress = dayOfMonth / daysInMonth;

  goals
    .filter((g) => g.category === "ventas" && g.targetValue > 0)
    .forEach((g) => {
      // Check if the goal deadline falls within this month
      if (!g.deadline) return;
      const deadline = new Date(g.deadline + "T23:59:59");
      if (deadline < monthStart || deadline > new Date(now.getFullYear(), now.getMonth() + 1, 0)) return;

      const expectedByNow = g.targetValue * monthProgress;
      const actualProgress = g.autoTrack ? monthSalesRevenue : g.currentValue;
      if (actualProgress < expectedByNow * 0.7 && monthProgress > 0.3) {
        const deficit = expectedByNow - actualProgress;
        alerts.push({
          id: makeId("ritmo_insuficiente", g.id),
          type: "ritmo_insuficiente",
          priority: "importante",
          title: `Ritmo insuficiente: ${g.title}`,
          description: `Al ritmo actual, no se alcanzará el objetivo. Deficit: $${deficit.toLocaleString()} vs lo esperado`,
          suggestedAction: "Intensificar acciones de venta esta semana · Revisar canal principal",
          relatedEntityId: g.id,
          relatedEntityName: g.title,
          calendarReady: true,
          whatsappReady: false,
          metadata: { goalId: g.id, expected: expectedByNow, actual: actualProgress, deficit },
          generatedAt: nowStr,
        });
      }
    });

  // ── Sort by priority ───────────────────────────────────────
  return alerts.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
}

// ─── System health ─────────────────────────────────────────────
export function getSystemHealth(alerts: GeneratedAlert[]): {
  level: "verde" | "amarillo" | "rojo";
  label: string;
  description: string;
} {
  const criticals = alerts.filter((a) => a.priority === "critica").length;
  const urgents = alerts.filter((a) => a.priority === "urgente").length;

  if (criticals > 0) return { level: "rojo", label: "Sistema en alerta", description: `${criticals} alerta${criticals > 1 ? "s" : ""} crítica${criticals > 1 ? "s" : ""} activa${criticals > 1 ? "s" : ""}` };
  if (urgents > 0) return { level: "amarillo", label: "Atención requerida", description: `${urgents} situación${urgents > 1 ? "es" : ""} urgente${urgents > 1 ? "s" : ""}` };
  if (alerts.length > 0) return { level: "amarillo", label: "Sin problemas críticos", description: `${alerts.length} sugerencia${alerts.length > 1 ? "s" : ""} de mejora` };
  return { level: "verde", label: "Todo en orden", description: "Sin alertas activas" };
}
