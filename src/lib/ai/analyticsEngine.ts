import type { BusinessContext } from "./contextManager";

// ─── Pattern types ────────────────────────────────────────────

export type PatternType =
  | "best_day" | "worst_day" | "weekly_trend" | "monthly_trend"
  | "top_product" | "slow_mover" | "stock_risk" | "goal_alert"
  | "productivity" | "content_gap" | "cash_flow";

export interface Insight {
  id: string;
  type: PatternType;
  headline: string;
  body: string;
  data?: Record<string, unknown>;
  impact: "alto" | "medio" | "bajo";
  actionHref?: string;
  actionLabel?: string;
}

const DAY_LABELS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

// ─── Main insights generator ──────────────────────────────────

export function generateInsights(ctx: BusinessContext): Insight[] {
  const insights: Insight[] = [];

  // ── 1. Best/worst selling day ─────────────────────────────
  if (ctx.bestDayOfWeek !== null) {
    const best  = ctx.bestDayOfWeek;
    const worst = ctx.worstDayOfWeek;
    const bestRev = ctx.dayOfWeekRevenue[best];

    insights.push({
      id: "best-day",
      type: "best_day",
      headline: `${DAY_LABELS[best]} es tu mejor día de ventas`,
      body: `Históricamente vendes ${fmt(bestRev)} los ${DAY_LABELS[best]}s. ${
        worst !== null && worst !== best
          ? `El ${DAY_LABELS[worst]} es tu día más flojo — enfocate en generar actividad ese día.`
          : "Asegurá tener stock disponible y contenido publicado ese día."
      }`,
      data: { bestDay: best, bestRevenue: bestRev, worstDay: worst },
      impact: "alto",
      actionHref: "/kpis",
      actionLabel: "Ver KPIs",
    });
  }

  // ── 2. Weekly trend ───────────────────────────────────────
  if (ctx.prevWeekRevenue > 0) {
    const growth = ctx.salesGrowthWeekly;
    const isUp   = growth > 5;
    const isDown = growth < -10;
    if (isUp || isDown) {
      insights.push({
        id: "weekly-trend",
        type: "weekly_trend",
        headline: isUp
          ? `Ventas semanales subieron ${growth.toFixed(0)}%`
          : `Ventas semanales cayeron ${Math.abs(growth).toFixed(0)}%`,
        body: isUp
          ? `Esta semana: ${fmt(ctx.weekRevenue)} vs. ${fmt(ctx.prevWeekRevenue)} la semana anterior. Buen ritmo, mantené el enfoque.`
          : `Esta semana: ${fmt(ctx.weekRevenue)} vs. ${fmt(ctx.prevWeekRevenue)} la semana anterior. Revisá el canal y activá contenido.`,
        impact: Math.abs(growth) > 25 ? "alto" : "medio",
        actionHref: isDown ? "/insights" : "/kpis",
        actionLabel: isDown ? "Ver recomendaciones" : "Ver KPIs",
      });
    }
  }

  // ── 3. Monthly trend ──────────────────────────────────────
  if (ctx.lastMonthRevenue > 0 && ctx.monthProgress > 0.3) {
    const growth = ctx.salesGrowthMonthly;
    const proj   = ctx.projectedMonthRevenue;
    insights.push({
      id: "monthly-trend",
      type: "monthly_trend",
      headline: `Proyección del mes: ${fmt(proj)}`,
      body: `Llevas ${fmt(ctx.monthRevenue)} con ${(ctx.monthProgress * 100).toFixed(0)}% del mes transcurrido. ${
        growth >= 0
          ? `El mes pasado cerró en ${fmt(ctx.lastMonthRevenue)} (+${growth.toFixed(0)}% de mejora proyectada).`
          : `El mes pasado cerró en ${fmt(ctx.lastMonthRevenue)}. Estás ${Math.abs(growth).toFixed(0)}% por debajo del ritmo.`
      }`,
      data: { projectedRevenue: proj, lastMonthRevenue: ctx.lastMonthRevenue },
      impact: Math.abs(growth) > 20 ? "alto" : "medio",
      actionHref: "/kpis",
      actionLabel: "Ver proyección",
    });
  }

  // ── 4. Top product insight ────────────────────────────────
  if (ctx.topProducts.length > 0) {
    const top = ctx.topProducts[0];
    const pct = ctx.thirtyDayRevenue > 0 ? (top.revenue / ctx.thirtyDayRevenue) * 100 : 0;
    insights.push({
      id: "top-product",
      type: "top_product",
      headline: `${top.name} genera el ${pct.toFixed(0)}% de tus ventas`,
      body: `Tu producto estrella vendió ${top.qty} unidades (${fmt(top.revenue)}) en 30 días — velocidad ${top.velocity.toFixed(1)} u/día. ${
        pct > 60
          ? "Alta concentración: asegurate de tener stock y un proveedor de respaldo."
          : "Buena diversificación de ingresos."
      }`,
      data: { productName: top.name, revenue: top.revenue, concentration: pct },
      impact: pct > 60 ? "alto" : "medio",
      actionHref: "/products",
      actionLabel: "Ver inventario",
    });
  }

  // ── 5. Slow movers ────────────────────────────────────────
  if (ctx.slowProducts.length > 0) {
    const worst = ctx.slowProducts[0];
    insights.push({
      id: "slow-mover",
      type: "slow_mover",
      headline: `${ctx.slowProducts.length} producto${ctx.slowProducts.length > 1 ? "s" : ""} sin movimiento`,
      body: `${worst.name} lleva ${worst.daysSinceLastSale > 300 ? "varios meses" : `${worst.daysSinceLastSale} días`} sin ventas con ${worst.stock} u. en stock. Publicar contenido sobre estos productos puede reactivarlos.`,
      data: { count: ctx.slowProducts.length, worstProduct: worst.name },
      impact: "medio",
      actionHref: "/centro",
      actionLabel: "Ver sugerencias",
    });
  }

  // ── 6. Stock risk ─────────────────────────────────────────
  const totalRisk = ctx.outOfStock.length + ctx.criticalStock.length;
  if (totalRisk > 0) {
    const urgentItem = ctx.outOfStock[0] ?? ctx.criticalStock[0];
    insights.push({
      id: "stock-risk",
      type: "stock_risk",
      headline: `${totalRisk} producto${totalRisk > 1 ? "s" : ""} en riesgo de stock`,
      body: ctx.outOfStock.length > 0
        ? `${ctx.outOfStock[0].name} está agotado — ventas bloqueadas. ${ctx.criticalStock.length > 0 ? `Además, ${ctx.criticalStock.length} producto(s) con stock crítico.` : ""}`
        : `${ctx.criticalStock[0].name}: ${ctx.criticalStock[0].daysLeft !== null ? `~${ctx.criticalStock[0].daysLeft} días de stock` : "bajo mínimo"}. Orderá reposición antes de quedarte sin stock.`,
      impact: ctx.outOfStock.length > 0 ? "alto" : "medio",
      actionHref: "/products",
      actionLabel: "Ver stock",
    });
  }

  // ── 7. Goals alert ────────────────────────────────────────
  if (ctx.goalsCritical > 0 || ctx.goalsLate > 0) {
    const total = ctx.goalsCritical + ctx.goalsLate;
    const lateGoal = ctx.goalsSummary.find((g) => g.status === "critica" || g.status === "atrasada");
    insights.push({
      id: "goal-alert",
      type: "goal_alert",
      headline: `${total} meta${total > 1 ? "s" : ""} necesita${total === 1 ? "" : "n"} atención`,
      body: lateGoal
        ? `"${lateGoal.title}" está al ${lateGoal.progress}% con ${lateGoal.daysLeft !== null ? `${lateGoal.daysLeft} días` : "tiempo"} restante. Revisá el plan de acción.`
        : "Algunas metas están atrasadas respecto al ritmo esperado.",
      impact: ctx.goalsCritical > 0 ? "alto" : "medio",
      actionHref: "/goals",
      actionLabel: "Ver metas",
    });
  }

  // ── 8. Productivity ───────────────────────────────────────
  if (ctx.overdueTasks >= 5) {
    insights.push({
      id: "productivity",
      type: "productivity",
      headline: `${ctx.overdueTasks} tareas vencidas acumuladas`,
      body: `La deuda de tareas genera fricción mental y operativa. Dedicá 30 minutos a revisar, completar o cancelar las vencidas para tener claridad.`,
      impact: ctx.overdueTasks >= 10 ? "alto" : "medio",
      actionHref: "/tasks",
      actionLabel: "Ver agenda",
    });
  }

  // ── 9. Revenue per goal alignment ────────────────────────
  if (ctx.monthRevenueGoal && ctx.monthRevenue > 0 && ctx.monthProgress > 0.15) {
    const targetSoFar = ctx.monthRevenueGoal * ctx.monthProgress;
    const gap = targetSoFar - ctx.monthRevenue;
    if (gap > 0 && gap > ctx.avgDailyRevenue * 2) {
      insights.push({
        id: "goal-revenue-gap",
        type: "cash_flow",
        headline: `Vas ${fmt(gap)} por detrás de tu meta mensual`,
        body: `Para alcanzar ${fmt(ctx.monthRevenueGoal)} este mes necesitás ${fmt((ctx.monthRevenueGoal - ctx.monthRevenue) / Math.max(1, ctx.daysLeftInMonth))} por día en los próximos ${ctx.daysLeftInMonth} días.`,
        impact: "alto",
        actionHref: "/goals",
        actionLabel: "Ver meta",
      });
    }
  }

  // Sort by impact
  const impactOrder = { alto: 0, medio: 1, bajo: 2 };
  return insights.sort((a, b) => impactOrder[a.impact] - impactOrder[b.impact]);
}

// ─── Metric helpers ───────────────────────────────────────────

export function getSystemHealthLabel(score: number): { label: string; color: string; emoji: string } {
  if (score >= 80) return { label: "Operando bien", color: "text-emerald-400", emoji: "✅" };
  if (score >= 60) return { label: "Atención requerida", color: "text-amber-400", emoji: "⚠️" };
  return { label: "Acción urgente", color: "text-red-400", emoji: "🚨" };
}

export function getSalesTrendLabel(growth: number): { label: string; color: string } {
  if (growth > 10)  return { label: `+${growth.toFixed(0)}% esta semana`, color: "text-emerald-400" };
  if (growth > 0)   return { label: `+${growth.toFixed(0)}% esta semana`, color: "text-emerald-400" };
  if (growth > -10) return { label: `${growth.toFixed(0)}% esta semana`, color: "text-amber-400" };
  return { label: `${growth.toFixed(0)}% esta semana`, color: "text-red-400" };
}
