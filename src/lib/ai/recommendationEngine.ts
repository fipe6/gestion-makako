import type { BusinessContext } from "./contextManager";

// ─── Types ────────────────────────────────────────────────────

export type RecCategory = "ventas" | "stock" | "metas" | "contenido" | "operaciones" | "finanzas";

export interface Recommendation {
  id: string;
  category: RecCategory;
  icon: string;
  title: string;
  body: string;
  why: string;          // data-driven reason
  impact: "alto" | "medio" | "bajo";
  urgency: "ahora" | "hoy" | "esta_semana" | "cuando_puedas";
  compositeScore: number;
  actionHref: string;
  actionLabel: string;
  canAutomate: boolean;
}

const URGENCY_SCORES: Record<Recommendation["urgency"], number> = {
  ahora: 100, hoy: 75, esta_semana: 50, cuando_puedas: 25,
};
const IMPACT_SCORES: Record<Recommendation["impact"], number> = {
  alto: 100, medio: 60, bajo: 30,
};

function score(r: Omit<Recommendation, "compositeScore">): Recommendation {
  return {
    ...r,
    compositeScore: Math.round(IMPACT_SCORES[r.impact] * 0.4 + URGENCY_SCORES[r.urgency] * 0.6),
  };
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

// ─── Engine ───────────────────────────────────────────────────

export function generateRecommendations(ctx: BusinessContext): Recommendation[] {
  const recs: Omit<Recommendation, "compositeScore">[] = [];

  // ── 1. Out of stock → immediate restock ──────────────────
  ctx.outOfStock.forEach((p) => {
    recs.push({
      id: `restock-agotado:${p.id}`,
      category: "stock",
      icon: "🔴",
      title: `Reponer ${p.name} de urgencia`,
      body: p.supplier
        ? `Contactar a ${p.supplier} hoy mismo. Cada día sin stock es ingreso perdido.`
        : "Buscar proveedor y hacer pedido urgente.",
      why: `${p.name} está agotado — ventas del producto bloqueadas`,
      impact: "alto",
      urgency: "ahora",
      actionHref: "/products",
      actionLabel: "Ver inventario",
      canAutomate: false,
    });
  });

  // ── 2. Critical stock → plan restock ─────────────────────
  ctx.criticalStock.slice(0, 3).forEach((p) => {
    recs.push({
      id: `restock-critico:${p.id}`,
      category: "stock",
      icon: "⚠️",
      title: `Pedir reposición: ${p.name}`,
      body: p.daysLeft !== null
        ? `Quedan ~${p.daysLeft} días de stock. ${p.supplier ? `Contactar ${p.supplier}` : "Crear pedido"} antes de quedarte sin mercadería.`
        : `Stock bajo mínimo (${p.stock}/${p.minStock} u.). Orderá antes de agotar.`,
      why: `Stock ≤ mínimo con ${p.daysLeft !== null ? `~${p.daysLeft}d` : "riesgo"} de quiebre`,
      impact: "alto",
      urgency: (p.daysLeft !== null && p.daysLeft < 5) ? "ahora" : "hoy",
      actionHref: "/products",
      actionLabel: "Ver stock",
      canAutomate: true,
    });
  });

  // ── 3. Sales drop → commercial action ────────────────────
  if (ctx.prevWeekRevenue > 0 && ctx.salesGrowthWeekly < -15) {
    const drop = Math.abs(ctx.salesGrowthWeekly).toFixed(0);
    recs.push({
      id: "ventas-caida",
      category: "ventas",
      icon: "📉",
      title: "Activar campaña de ventas",
      body: `Las ventas bajaron ${drop}% vs. la semana anterior. Publicar contenido promocional hoy puede revertir la tendencia antes de fin de semana.`,
      why: `Caída del ${drop}% semana a semana (${fmt(ctx.weekRevenue)} vs. ${fmt(ctx.prevWeekRevenue)})`,
      impact: "alto",
      urgency: "hoy",
      actionHref: "/insights",
      actionLabel: "Ver estrategias",
      canAutomate: false,
    });
  }

  // ── 4. Best day leverage ──────────────────────────────────
  if (ctx.bestDayOfWeek !== null) {
    const DAY_LABELS = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
    const best = ctx.bestDayOfWeek;
    const dayStr = DAY_LABELS[best];
    const dow = ctx.dayOfWeek;
    const daysUntil = (best - dow + 7) % 7;
    if (daysUntil <= 2 && daysUntil > 0) {
      recs.push({
        id: "best-day-leverage",
        category: "ventas",
        icon: "⭐",
        title: `Preparar campaña para el ${dayStr}`,
        body: `El ${dayStr} es tu mejor día de ventas. En ${daysUntil} día${daysUntil > 1 ? "s" : ""} — publicá contenido hoy para generar expectativa.`,
        why: `${dayStr} es históricamente tu día de mayor conversión`,
        impact: "alto",
        urgency: "hoy",
        actionHref: "/tasks",
        actionLabel: "Crear tarea",
        canAutomate: false,
      });
    }
  }

  // ── 5. Slow movers → promote ──────────────────────────────
  if (ctx.slowProducts.length > 0) {
    const p = ctx.slowProducts[0];
    recs.push({
      id: `promover-lento:${p.id}`,
      category: "contenido",
      icon: "🐌",
      title: `Crear contenido de ${p.name}`,
      body: `${p.name} lleva ${p.daysSinceLastSale > 300 ? "meses" : `${p.daysSinceLastSale} días`} sin ventas con ${p.stock} u. en stock. Un reel puede generar interés inmediato.`,
      why: `${p.daysSinceLastSale} días sin movimiento`,
      impact: "medio",
      urgency: "esta_semana",
      actionHref: "/tasks",
      actionLabel: "Crear tarea",
      canAutomate: false,
    });
  }

  // ── 6. Top product — double down ─────────────────────────
  if (ctx.topProducts.length > 0) {
    const top = ctx.topProducts[0];
    const isLowStock = ctx.criticalStock.some((c) => c.id === top.id);
    if (!isLowStock) {
      recs.push({
        id: `reforzar-top:${top.id}`,
        category: "ventas",
        icon: "🚀",
        title: `Potenciar ventas de ${top.name}`,
        body: `Tu producto estrella generó ${fmt(top.revenue)} en 30 días. Crear contenido específico puede aumentar su rotación (actualmente ${top.velocity.toFixed(1)} u/día).`,
        why: `${top.name} es tu mayor fuente de ingresos (${fmt(top.revenue)})`,
        impact: "alto",
        urgency: "esta_semana",
        actionHref: "/tasks",
        actionLabel: "Crear tarea",
        canAutomate: false,
      });
    }
  }

  // ── 7. Goals behind → recovery plan ──────────────────────
  const lateGoals = ctx.goalsSummary.filter((g) => g.status === "atrasada" || g.status === "critica");
  lateGoals.slice(0, 2).forEach((g) => {
    recs.push({
      id: `meta-recuperar:${g.id}`,
      category: "metas",
      icon: "🎯",
      title: `Plan de recuperación: ${g.title}`,
      body: `La meta "${g.title}" está al ${g.progress}%${g.daysLeft !== null ? ` con ${g.daysLeft} días restantes` : ""}. Definir acciones diarias específicas para cerrar la brecha.`,
      why: `Meta con status ${g.status} (${g.progress}% de avance)`,
      impact: "alto",
      urgency: g.status === "critica" ? "ahora" : "hoy",
      actionHref: "/goals",
      actionLabel: "Ver meta",
      canAutomate: false,
    });
  });

  // ── 8. Month projection gap ───────────────────────────────
  if (ctx.monthRevenueGoal && ctx.monthProgress > 0.2) {
    const needed = ctx.monthRevenueGoal - ctx.monthRevenue;
    const dailyNeeded = needed / Math.max(1, ctx.daysLeftInMonth);
    if (dailyNeeded > ctx.avgDailyRevenue * 1.5) {
      recs.push({
        id: "proyeccion-gap",
        category: "ventas",
        icon: "📊",
        title: "Aumentar ritmo de ventas diarias",
        body: `Para llegar a la meta mensual de ${fmt(ctx.monthRevenueGoal)} necesitás ${fmt(dailyNeeded)}/día en los próximos ${ctx.daysLeftInMonth} días (tu promedio actual es ${fmt(ctx.avgDailyRevenue)}/día).`,
        why: `Ritmo actual insuficiente para alcanzar meta mensual`,
        impact: "alto",
        urgency: ctx.daysLeftInMonth < 10 ? "ahora" : "hoy",
        actionHref: "/insights",
        actionLabel: "Ver estrategias",
        canAutomate: false,
      });
    }
  }

  // ── 9. Content goal ───────────────────────────────────────
  const contentGoal = ctx.goalsSummary.find((g) => g.category === "contenido" && g.status !== "completada");
  if (contentGoal && contentGoal.progress < 50) {
    recs.push({
      id: "contenido-gap",
      category: "contenido",
      icon: "🎬",
      title: "Grabación de contenido pendiente",
      body: `Tu meta de contenido está al ${contentGoal.progress}%. Bloqueá 2 horas para grabar varios reels en batch — es más eficiente.`,
      why: `Meta de contenido ${contentGoal.progress}% con ${contentGoal.daysLeft ?? "?"} días restantes`,
      impact: "medio",
      urgency: "esta_semana",
      actionHref: "/goals",
      actionLabel: "Ver meta",
      canAutomate: false,
    });
  }

  // ── 10. Task backlog cleanup ──────────────────────────────
  if (ctx.overdueTasks >= 7) {
    recs.push({
      id: "backlog-cleanup",
      category: "operaciones",
      icon: "📋",
      title: "Limpiar backlog de tareas",
      body: `${ctx.overdueTasks} tareas vencidas generan fricción. Dedicá 30 min a revisar: completar lo que ya hiciste, cancelar lo que ya no aplica.`,
      why: `${ctx.overdueTasks} tareas vencidas acumuladas`,
      impact: "medio",
      urgency: "hoy",
      actionHref: "/tasks",
      actionLabel: "Ver agenda",
      canAutomate: false,
    });
  }

  // Sort by composite score
  const scored = recs.map(score);
  return scored.sort((a, b) => b.compositeScore - a.compositeScore).slice(0, 8);
}

// ─── Urgency labels ───────────────────────────────────────────

export const URGENCY_LABELS: Record<Recommendation["urgency"], string> = {
  ahora:        "Ahora",
  hoy:          "Hoy",
  esta_semana:  "Esta semana",
  cuando_puedas: "Cuando puedas",
};

export const URGENCY_COLORS: Record<Recommendation["urgency"], string> = {
  ahora:        "text-red-400",
  hoy:          "text-amber-400",
  esta_semana:  "text-blue-400",
  cuando_puedas: "text-slate-400",
};

export const CATEGORY_LABELS: Record<RecCategory, string> = {
  ventas: "Ventas", stock: "Stock", metas: "Metas",
  contenido: "Contenido", operaciones: "Operaciones", finanzas: "Finanzas",
};
