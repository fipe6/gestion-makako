import type { Product, InventoryMovement, Sale, Goal, Task } from "./types";
import { computeGoalProgress, getDaysUntilDeadline } from "./types";

// ─── Types ────────────────────────────────────────────────────
export type RecommendationType =
  | "ventas" | "stock" | "metas" | "productividad" | "financiero" | "operaciones";

export type RecommendationPriority = "normal" | "importante" | "urgente" | "critica";

export interface Recommendation {
  id: string;
  type: RecommendationType;
  priority: RecommendationPriority;
  title: string;
  reason: string;
  suggestedAction: string;
  expectedImpact: string;
  relatedEntityId?: string;
  relatedEntityName?: string;
  aiReady: boolean;          // flags content as AI-enhanceable
  metadata: Record<string, unknown>;
  generatedAt: string;
}

export interface MetricSnapshot {
  totalRevenueLast30: number;
  totalRevenueLast7: number;
  totalRevenuePrev7: number;
  totalProfitLast30: number;
  avgMarginPct: number;
  salesCountLast7: number;
  bestSellerName: string;
  bestSellerRevenue: number;
  bestMarginProductName: string;
  bestMarginPct: number;
  criticalStockCount: number;
  outOfStockCount: number;
  deadStockCount: number;
  goalsTotal: number;
  goalsOnTrack: number;
  goalsOverdue: number;
  tasksTotal: number;
  tasksDone: number;
  tasksOverdue: number;
  tasksCritical: number;
}

export interface ScoreBreakdown { label: string; score: number; max: number; note: string }

export interface SystemScore {
  total: number;        // 0–100
  level: "excelente" | "bueno" | "regular" | "critico";
  breakdown: ScoreBreakdown[];
}

// Storage
const HISTORY_KEY = "makako-rec-history-v1";

interface RecAction { id: string; action: "aplicada" | "descartada"; ts: string }

export function getRecHistory(): RecAction[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]"); } catch { return []; }
}

export function recordRecAction(id: string, action: "aplicada" | "descartada") {
  const h = getRecHistory().filter((r) => r.id !== id);
  h.unshift({ id, action, ts: new Date().toISOString() });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 50)));
}

export function getActedIds(): Set<string> {
  return new Set(getRecHistory().map((r) => r.id));
}

// ─── Metrics snapshot ─────────────────────────────────────────
export function computeMetrics(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[],
  movements: InventoryMovement[],
): MetricSnapshot {
  const now = new Date();
  const d30 = new Date(now); d30.setDate(now.getDate() - 30);
  const d7  = new Date(now); d7.setDate(now.getDate() - 7);
  const d14 = new Date(now); d14.setDate(now.getDate() - 14);
  const prevD7 = new Date(now); prevD7.setDate(now.getDate() - 14);
  const today = now.toISOString().split("T")[0];

  const sales30 = sales.filter((s) => new Date(s.date + "T12:00:00") >= d30);
  const sales7  = sales.filter((s) => new Date(s.date + "T12:00:00") >= d7);
  const salesPrev7 = sales.filter((s) => {
    const d = new Date(s.date + "T12:00:00");
    return d >= prevD7 && d < d7;
  });

  const totalRevenueLast30 = sales30.reduce((s, x) => s + x.totalRevenue, 0);
  const totalRevenueLast7  = sales7.reduce((s, x) => s + x.totalRevenue, 0);
  const totalRevenuePrev7  = salesPrev7.reduce((s, x) => s + x.totalRevenue, 0);
  const totalProfitLast30  = sales30.reduce((s, x) => s + x.profit, 0);
  const avgMarginPct = totalRevenueLast30 > 0 ? (totalProfitLast30 / totalRevenueLast30) * 100 : 0;

  // Best seller
  const revByProduct: Record<string, { name: string; rev: number; profit: number; qty: number }> = {};
  sales30.forEach((s) => {
    if (!revByProduct[s.productId]) revByProduct[s.productId] = { name: s.productName, rev: 0, profit: 0, qty: 0 };
    revByProduct[s.productId].rev += s.totalRevenue;
    revByProduct[s.productId].profit += s.profit;
    revByProduct[s.productId].qty += s.quantity;
  });
  const sorted = Object.values(revByProduct).sort((a, b) => b.rev - a.rev);
  const sortedByMargin = Object.values(revByProduct).sort((a, b) => (b.profit / b.rev) - (a.profit / a.rev));

  // Dead stock: products with stock > 0 but no sales in 14 days
  const soldProductIds14 = new Set(sales.filter((s) => new Date(s.date + "T12:00:00") >= d14).map((s) => s.productId));
  const deadStockProducts = products.filter((p) => p.stock > 0 && !soldProductIds14.has(p.id));

  // Goals
  const goalsTotal = goals.filter((g) => g.status !== "completada").length;
  const goalsOverdue = goals.filter((g) => g.status === "atrasada").length;
  const goalsOnTrack = goals.filter((g) => ["en_progreso", "pendiente"].includes(g.status) && g.status !== "atrasada").length;

  // Tasks
  const activeTasks = tasks.filter((t) => t.status !== "cancelada");
  const tasksDone = tasks.filter((t) => t.status === "completada" && t.date === today).length;
  const tasksOverdue = tasks.filter((t) => t.date < today && t.status !== "completada" && t.status !== "cancelada").length;
  const tasksCritical = tasks.filter((t) => t.priority === "critica" && t.status !== "completada" && t.status !== "cancelada").length;

  return {
    totalRevenueLast30,
    totalRevenueLast7,
    totalRevenuePrev7,
    totalProfitLast30,
    avgMarginPct,
    salesCountLast7: sales7.length,
    bestSellerName: sorted[0]?.name ?? "—",
    bestSellerRevenue: sorted[0]?.rev ?? 0,
    bestMarginProductName: sortedByMargin[0]?.name ?? "—",
    bestMarginPct: sortedByMargin[0] ? (sortedByMargin[0].profit / sortedByMargin[0].rev) * 100 : 0,
    criticalStockCount: products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length,
    outOfStockCount: products.filter((p) => p.stock === 0).length,
    deadStockCount: deadStockProducts.length,
    goalsTotal,
    goalsOnTrack,
    goalsOverdue,
    tasksTotal: activeTasks.length,
    tasksDone,
    tasksOverdue,
    tasksCritical,
  };
}

// ─── Recommendation engine ────────────────────────────────────
export function generateRecommendations(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[],
  movements: InventoryMovement[],
): Recommendation[] {
  const recs: Recommendation[] = [];
  const now = new Date().toISOString();
  const nowDate = new Date();
  const d30 = new Date(nowDate); d30.setDate(nowDate.getDate() - 30);
  const d14 = new Date(nowDate); d14.setDate(nowDate.getDate() - 14);
  const d7  = new Date(nowDate); d7.setDate(nowDate.getDate() - 7);
  const today = nowDate.toISOString().split("T")[0];

  function rec(
    type: RecommendationType,
    priority: RecommendationPriority,
    id: string,
    title: string,
    reason: string,
    suggestedAction: string,
    expectedImpact: string,
    opts: { entityId?: string; entityName?: string; aiReady?: boolean; meta?: Record<string, unknown> } = {}
  ): Recommendation {
    return {
      id: `rec:${type}:${id}`,
      type, priority, title, reason, suggestedAction, expectedImpact,
      relatedEntityId: opts.entityId,
      relatedEntityName: opts.entityName,
      aiReady: opts.aiReady ?? false,
      metadata: opts.meta ?? {},
      generatedAt: now,
    };
  }

  // ── 1. Sales analysis ──────────────────────────────────────
  const sales30 = sales.filter((s) => new Date(s.date + "T12:00:00") >= d30);
  const sales7  = sales.filter((s) => new Date(s.date + "T12:00:00") >= d7);
  const salesPrev7 = sales.filter((s) => {
    const d = new Date(s.date + "T12:00:00");
    return d >= new Date(nowDate.getTime() - 14*86400000) && d < d7;
  });

  const rev7  = sales7.reduce((s, x) => s + x.totalRevenue, 0);
  const revP7 = salesPrev7.reduce((s, x) => s + x.totalRevenue, 0);
  const rev30 = sales30.reduce((s, x) => s + x.totalRevenue, 0);

  if (revP7 > 0 && rev7 < revP7 * 0.8) {
    const drop = Math.round(((revP7 - rev7) / revP7) * 100);
    recs.push(rec("ventas", drop > 40 ? "urgente" : "importante", "ventas-bajas",
      `Ventas cayeron ${drop}% esta semana`,
      `Los últimos 7 días generaron $${rev7.toLocaleString()} vs $${revP7.toLocaleString()} la semana anterior`,
      "Publicar oferta o promoción hoy · Activar contenido en redes · Contactar clientes recurrentes",
      `Recuperar ~$${Math.round((revP7 - rev7) * 0.5).toLocaleString()} en los próximos 7 días`,
      { aiReady: true, meta: { rev7, revP7, drop } }
    ));
  }

  // No sales recorded in 3+ days
  if (sales.length > 0) {
    const lastSale = new Date(sales[0].date + "T12:00:00");
    const daysSince = Math.floor((nowDate.getTime() - lastSale.getTime()) / 86400000);
    if (daysSince >= 3) {
      recs.push(rec("operaciones", daysSince >= 7 ? "urgente" : "importante", "sin-ventas",
        `${daysSince} días sin ventas registradas`,
        `La última venta fue el ${lastSale.toLocaleDateString("es-AR")}`,
        "Verificar si hay ventas sin registrar · Revisar canal de ventas · Activar estrategia de captación",
        "Mantener historial preciso + detectar problemas de canal a tiempo",
        { aiReady: true, meta: { daysSince } }
      ));
    }
  }

  // Low margin overall
  const profit30 = sales30.reduce((s, x) => s + x.profit, 0);
  const margin30 = rev30 > 0 ? (profit30 / rev30) * 100 : 0;
  if (rev30 > 0 && margin30 < 20) {
    recs.push(rec("financiero", "importante", "margen-bajo",
      `Margen neto bajo: ${margin30.toFixed(1)}%`,
      `Promedio últimos 30 días: ${margin30.toFixed(1)}% de margen sobre $${rev30.toLocaleString()} en ventas`,
      "Revisar precios de venta · Negociar mejores costos con proveedor · Reducir descuentos",
      `Cada punto porcentual de mejora = ~$${Math.round(rev30 / 100).toLocaleString()} adicional de utilidad`,
      { aiReady: true, meta: { margin30, rev30, profit30 } }
    ));
  }

  // Best-selling product analysis — per product
  const revByProduct: Record<string, { name: string; rev: number; profit: number; qty: number; productId: string }> = {};
  sales30.forEach((s) => {
    if (!revByProduct[s.productId]) revByProduct[s.productId] = { name: s.productName, rev: 0, profit: 0, qty: 0, productId: s.productId };
    revByProduct[s.productId].rev += s.totalRevenue;
    revByProduct[s.productId].profit += s.profit;
    revByProduct[s.productId].qty += s.quantity;
  });
  const topSeller = Object.values(revByProduct).sort((a, b) => b.rev - a.rev)[0];

  // Best seller near stockout
  if (topSeller) {
    const product = products.find((p) => p.id === topSeller.productId);
    if (product && product.stock > 0 && product.stock <= product.minStock * 2) {
      recs.push(rec("stock", "urgente", `top-seller-stock-${product.id}`,
        `Tu producto más vendido está por agotarse`,
        `${product.name} generó $${topSeller.rev.toLocaleString()} en 30 días y tiene solo ${product.stock} unidades`,
        `Reponer ${product.name} urgente — ${product.supplier ? `contactar ${product.supplier}` : "crear pedido de reposición"}`,
        "Evitar pérdida de ventas del producto estrella",
        { entityId: product.id, entityName: product.name, aiReady: false, meta: { stock: product.stock, revenue: topSeller.rev } }
      ));
    }
  }

  // ── 2. Stock analysis ──────────────────────────────────────
  // Dead stock (stock > 0 but no sales in 14 days)
  const soldIds14 = new Set(sales.filter((s) => new Date(s.date + "T12:00:00") >= d14).map((s) => s.productId));
  const deadStock = products.filter((p) => p.stock > p.minStock * 2 && !soldIds14.has(p.id));
  if (deadStock.length > 0) {
    const worst = deadStock.sort((a, b) => b.stock - a.stock)[0];
    recs.push(rec("stock", deadStock.length > 2 ? "urgente" : "importante", "dead-stock",
      `${deadStock.length} producto${deadStock.length > 1 ? "s" : ""} sin movimiento en 14 días`,
      `Ej: ${worst.name} tiene ${worst.stock} unidades sin venderse. Capital inmovilizado.`,
      "Hacer promoción de liquidación · Ofrecer descuento especial · Reagrupar como combo",
      "Liberar capital + reducir riesgo de vencimiento/obsolescencia",
      { entityName: worst.name, aiReady: true, meta: { count: deadStock.length, worstProduct: worst.name } }
    ));
  }

  // Overstock detection
  const oversold = products.filter((p) => p.stock > p.minStock * 5);
  if (oversold.length > 0) {
    recs.push(rec("stock", "normal", "overstock",
      `Sobrestock en ${oversold.length} producto${oversold.length > 1 ? "s" : ""}`,
      `Productos con stock 5x por encima del mínimo. Capital inmovilizado sin necesidad.`,
      "Reducir próximos pedidos de estos productos · Redirigir capital a mejor rotación",
      "Optimizar capital de trabajo e inventario",
      { aiReady: false, meta: { count: oversold.length } }
    ));
  }

  // ── 3. Goals analysis ─────────────────────────────────────
  const overdueGoals = goals.filter((g) => g.status === "atrasada");
  if (overdueGoals.length > 0) {
    recs.push(rec("metas", overdueGoals.length > 1 ? "urgente" : "importante", "metas-atrasadas",
      `${overdueGoals.length} meta${overdueGoals.length > 1 ? "s" : ""} atrasada${overdueGoals.length > 1 ? "s" : ""}`,
      `Deadlines vencidos: ${overdueGoals.slice(0, 2).map((g) => g.title).join(", ")}`,
      "Revisar cada meta atrasada · Actualizar deadline o cerrar las no relevantes · Definir plan de recuperación",
      "Mantener sistema de metas relevante y motivador",
      { aiReady: true, meta: { count: overdueGoals.length } }
    ));
  }

  // Goal with 0 progress and >40% time elapsed
  goals.forEach((g) => {
    if (g.targetValue <= 0 || g.status === "completada" || g.status === "atrasada") return;
    const progress = computeGoalProgress(g);
    if (!g.deadline) return;
    const daysLeft = getDaysUntilDeadline(g.deadline);
    const totalDays = Math.ceil((new Date(g.deadline + "T12:00:00").getTime() - new Date(g.createdAt).getTime()) / 86400000);
    const elapsedPct = totalDays > 0 ? Math.max(0, 1 - (daysLeft ?? 0) / totalDays) * 100 : 0;
    if (progress === 0 && elapsedPct > 40) {
      recs.push(rec("metas", "importante", `meta-sin-progreso-${g.id}`,
        `Meta sin progreso: ${g.title}`,
        `${elapsedPct.toFixed(0)}% del tiempo transcurrido con 0% de avance`,
        "Definir primer paso concreto hoy · Asignar bloque de tiempo en agenda · Revisar si la meta sigue siendo relevante",
        "Recuperar impulso antes de que sea irrecuperable",
        { entityId: g.id, entityName: g.title, aiReady: true, meta: { progress, elapsedPct, daysLeft } }
      ));
    }
  });

  // No goals set
  if (goals.length === 0) {
    recs.push(rec("metas", "importante", "sin-metas",
      "Sin metas definidas",
      "El sistema de metas no tiene objetivos activos. Las empresas con metas claras crecen 2x más rápido.",
      "Crear al menos 1 meta de ventas y 1 de contenido para este mes",
      "Foco estratégico, mejor toma de decisiones y motivación sostenida",
      { aiReady: true }
    ));
  }

  // ── 4. Productivity / Tasks analysis ──────────────────────
  const overdueTaskCount = tasks.filter((t) => t.date < today && t.status !== "completada" && t.status !== "cancelada").length;
  if (overdueTaskCount >= 3) {
    recs.push(rec("productividad", overdueTaskCount >= 7 ? "urgente" : "importante", "tareas-vencidas",
      `${overdueTaskCount} tareas vencidas acumuladas`,
      "Las tareas pendientes sin completar generan carga cognitiva y bloquean el flujo de trabajo",
      "Revisar cada tarea vencida: completar, reprogramar o cancelar. Reorganizar agenda.",
      "Reducir deuda de tareas y recuperar capacidad operativa",
      { aiReady: true, meta: { count: overdueTaskCount } }
    ));
  }

  const criticalTasks = tasks.filter((t) => t.priority === "critica" && t.status !== "completada" && t.status !== "cancelada");
  if (criticalTasks.length >= 3) {
    recs.push(rec("productividad", "urgente", "sobrecarga-critica",
      `${criticalTasks.length} tareas críticas simultáneas`,
      "Demasiadas tareas en nivel crítico reduce la efectividad. Lo urgente desplaza lo importante.",
      "Priorizar solo 1-2 críticas para hoy · Degradar las demás a urgente si pueden esperar",
      "Mejor foco, menor estrés, mayor tasa de completado",
      { aiReady: true, meta: { count: criticalTasks.length } }
    ));
  }

  // ── 5. Positive reinforcement ──────────────────────────────
  const completedToday = tasks.filter((t) => t.status === "completada" && t.date === today).length;
  const allClear = overdueGoals.length === 0 && deadStock.length === 0 && overdueTaskCount === 0 && (revP7 === 0 || rev7 >= revP7 * 0.8);
  if (allClear && rev30 > 0) {
    recs.push(rec("operaciones", "normal", "sistema-saludable",
      "Sistema operando correctamente",
      `Sin alertas críticas · Ventas activas ($${rev30.toLocaleString()} en 30 días) · Sin stock crítico`,
      "Momento ideal para revisar nuevos productos o explorar nuevos canales de venta",
      "Capitalizar el momento de estabilidad para crecer",
      { aiReady: true }
    ));
  }

  // ── Sort by priority ───────────────────────────────────────
  const ORDER: Record<RecommendationPriority, number> = { critica: 0, urgente: 1, importante: 2, normal: 3 };
  return recs.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
}

// ─── System Score ─────────────────────────────────────────────
export function computeSystemScore(
  products: Product[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[],
  movements: InventoryMovement[],
): SystemScore {
  const now = new Date();
  const d30 = new Date(now); d30.setDate(now.getDate() - 30);
  const d7  = new Date(now); d7.setDate(now.getDate() - 7);
  const today = now.toISOString().split("T")[0];

  // Sales score (0–30)
  const sales30 = sales.filter((s) => new Date(s.date + "T12:00:00") >= d30);
  const sales7  = sales.filter((s) => new Date(s.date + "T12:00:00") >= d7);
  const salesPrev7 = sales.filter((s) => {
    const d = new Date(s.date + "T12:00:00");
    return d >= new Date(now.getTime() - 14*86400000) && d < d7;
  });
  const rev7 = sales7.reduce((s, x) => s + x.totalRevenue, 0);
  const revP7 = salesPrev7.reduce((s, x) => s + x.totalRevenue, 0);
  const salesTrend = revP7 > 0 ? rev7 / revP7 : 1;
  let salesScore = 30;
  if (sales30.length === 0) salesScore = 5;
  else if (salesTrend < 0.6) salesScore = 10;
  else if (salesTrend < 0.8) salesScore = 20;

  // Stock score (0–25)
  const outOfStock = products.filter((p) => p.stock === 0).length;
  const criticalStock = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
  let stockScore = 25;
  stockScore -= Math.min(outOfStock * 5, 15);
  stockScore -= Math.min(criticalStock * 3, 10);
  stockScore = Math.max(stockScore, 0);

  // Goals score (0–25)
  const overdueGoals = goals.filter((g) => g.status === "atrasada").length;
  const criticalGoals = goals.filter((g) => g.status === "critica").length;
  let goalsScore = goals.length === 0 ? 12 : 25;
  goalsScore -= Math.min(overdueGoals * 5, 15);
  goalsScore -= Math.min(criticalGoals * 4, 10);
  goalsScore = Math.max(goalsScore, 0);

  // Tasks score (0–20)
  const overdueTasks = tasks.filter((t) => t.date < today && t.status !== "completada" && t.status !== "cancelada").length;
  const criticalTasks = tasks.filter((t) => t.priority === "critica" && t.status !== "completada" && t.status !== "cancelada").length;
  let tasksScore = 20;
  tasksScore -= Math.min(overdueTasks * 2, 10);
  tasksScore -= Math.min(criticalTasks * 2, 8);
  tasksScore = Math.max(tasksScore, 0);

  const total = Math.round(salesScore + stockScore + goalsScore + tasksScore);

  return {
    total,
    level: total >= 85 ? "excelente" : total >= 65 ? "bueno" : total >= 40 ? "regular" : "critico",
    breakdown: [
      { label: "Ventas", score: salesScore, max: 30, note: salesScore >= 25 ? "Tendencia positiva" : salesScore >= 15 ? "Necesita atención" : "Caída importante" },
      { label: "Stock",  score: stockScore, max: 25, note: stockScore >= 20 ? "Inventario saludable" : stockScore >= 10 ? "Productos en riesgo" : "Stock crítico" },
      { label: "Metas",  score: goalsScore, max: 25, note: goalsScore >= 20 ? "En buen camino" : goalsScore >= 10 ? "Metas atrasadas" : "Requiere acción" },
      { label: "Tareas", score: tasksScore, max: 20, note: tasksScore >= 16 ? "Agenda bajo control" : tasksScore >= 8 ? "Tareas acumuladas" : "Sobrecarga crítica" },
    ],
  };
}

// ─── Constants ────────────────────────────────────────────────
export const REC_TYPE_ICONS: Record<RecommendationType, string> = {
  ventas: "💰", stock: "📦", metas: "🎯",
  productividad: "⚡", financiero: "📊", operaciones: "⚙️",
};

export const REC_TYPE_LABELS: Record<RecommendationType, string> = {
  ventas: "Ventas", stock: "Stock", metas: "Metas",
  productividad: "Productividad", financiero: "Financiero", operaciones: "Operaciones",
};

export const REC_PRIORITY_COLORS: Record<RecommendationPriority, string> = {
  normal: "text-slate-400 bg-slate-500/10 border-slate-500/20",
  importante: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  urgente: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  critica: "text-red-400 bg-red-500/10 border-red-500/20",
};

export const REC_PRIORITY_BORDER: Record<RecommendationPriority, string> = {
  normal: "border-border",
  importante: "border-blue-500/20",
  urgente: "border-amber-500/30",
  critica: "border-red-500/30 bg-red-500/3",
};

export const SCORE_COLORS = {
  excelente: { ring: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/30", label: "text-emerald-400", bar: "bg-emerald-400" },
  bueno:     { ring: "text-blue-400",    bg: "bg-blue-500/10 border-blue-500/30",       label: "text-blue-400",    bar: "bg-blue-400" },
  regular:   { ring: "text-amber-400",   bg: "bg-amber-500/10 border-amber-500/30",     label: "text-amber-400",   bar: "bg-amber-400" },
  critico:   { ring: "text-red-400",     bg: "bg-red-500/10 border-red-500/30",         label: "text-red-400",     bar: "bg-red-400 animate-pulse" },
};
