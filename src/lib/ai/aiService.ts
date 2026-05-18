import type { BusinessContext } from "./contextManager";
import type { Insight } from "./analyticsEngine";
import type { Recommendation } from "./recommendationEngine";
import { generateInsights } from "./analyticsEngine";
import { generateRecommendations } from "./recommendationEngine";

// ─── Question types ───────────────────────────────────────────

export type QuestionId =
  | "como_voy_mes"
  | "prioridad_hoy"
  | "mejores_productos"
  | "stock_reponer"
  | "metas_cumpliendo"
  | "tareas_importantes"
  | "mejor_dia"
  | "como_contenido"
  | "resumen_negocio"
  | "flujo_caja";

export interface QuickQuestion {
  id: QuestionId;
  label: string;
  icon: string;
  shortLabel: string;
}

export const QUICK_QUESTIONS: QuickQuestion[] = [
  { id: "como_voy_mes",       icon: "📊", label: "¿Cómo voy este mes?",         shortLabel: "Este mes" },
  { id: "prioridad_hoy",      icon: "⚡", label: "¿Qué priorizo hoy?",          shortLabel: "Prioridad" },
  { id: "mejores_productos",  icon: "🏆", label: "¿Qué se vende más?",          shortLabel: "Top productos" },
  { id: "stock_reponer",      icon: "📦", label: "¿Qué stock repongo?",         shortLabel: "Stock" },
  { id: "metas_cumpliendo",   icon: "🎯", label: "¿Cómo van mis metas?",        shortLabel: "Metas" },
  { id: "tareas_importantes", icon: "✅", label: "¿Qué tareas son urgentes?",   shortLabel: "Tareas" },
  { id: "mejor_dia",          icon: "📅", label: "¿Cuál es mi mejor día?",      shortLabel: "Mejor día" },
  { id: "resumen_negocio",    icon: "🔍", label: "Dame un resumen del negocio", shortLabel: "Resumen" },
];

// ─── AI Response ──────────────────────────────────────────────

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  questionId?: QuestionId;
  insights?: Insight[];
  recommendations?: Recommendation[];
  metrics?: Array<{ label: string; value: string; color?: string; sub?: string }>;
  timestamp: string;
}

// ─── Number formatter ─────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

function pct(n: number, decimals = 0): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(decimals)}%`;
}

const DAY_LABELS = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];

// ─── Question handlers ────────────────────────────────────────

type Handler = (ctx: BusinessContext) => Omit<AIMessage, "id" | "role" | "timestamp">;

const handlers: Record<QuestionId, Handler> = {

  // ── ¿Cómo voy este mes? ─────────────────────────────────
  como_voy_mes(ctx) {
    const prog = (ctx.monthProgress * 100).toFixed(0);
    const goalPct = ctx.monthRevenueGoal
      ? ((ctx.monthRevenue / ctx.monthRevenueGoal) * 100).toFixed(0)
      : null;

    let content = `Llevás ${fmt(ctx.monthRevenue)} en ventas con el ${prog}% del mes transcurrido.`;
    if (ctx.projectedMonthRevenue > 0) {
      content += ` Al ritmo actual, cerrarías el mes en ${fmt(ctx.projectedMonthRevenue)}.`;
    }
    if (goalPct) {
      const isOk = parseFloat(goalPct) >= parseFloat(prog);
      content += ` ${isOk ? "✅ Estás en línea con tu meta." : `⚠️ Estás al ${goalPct}% de tu meta (meta esperada: ${fmt(ctx.monthRevenueGoal! * ctx.monthProgress)}).`}`;
    }
    if (ctx.salesGrowthMonthly > 0) {
      content += ` Respecto al mes pasado, mejoró ${ctx.salesGrowthMonthly.toFixed(0)}%.`;
    } else if (ctx.lastMonthRevenue > 0) {
      content += ` Respecto al mes pasado (${fmt(ctx.lastMonthRevenue)}), estás ${ctx.salesGrowthMonthly.toFixed(0)}%.`;
    }

    return {
      questionId: "como_voy_mes",
      content,
      metrics: [
        { label: "Mes actual", value: fmt(ctx.monthRevenue), color: "text-emerald-400" },
        { label: "Proyección", value: fmt(ctx.projectedMonthRevenue), color: "text-primary" },
        ...(ctx.monthRevenueGoal ? [{ label: "Meta", value: fmt(ctx.monthRevenueGoal), sub: `${goalPct}% logrado` }] : []),
        { label: "Mes anterior", value: fmt(ctx.lastMonthRevenue), sub: pct(ctx.salesGrowthMonthly) },
      ],
      recommendations: generateRecommendations(ctx).filter((r) => r.category === "ventas" || r.category === "metas").slice(0, 3),
    };
  },

  // ── ¿Qué priorizo hoy? ──────────────────────────────────
  prioridad_hoy(ctx) {
    const items: string[] = [];
    if (ctx.outOfStock.length > 0) {
      items.push(`🔴 Reponer ${ctx.outOfStock[0].name} (agotado — ventas bloqueadas)`);
    }
    if (ctx.criticalStock.length > 0) {
      items.push(`⚠️ Pedir reposición de ${ctx.criticalStock[0].name} (${ctx.criticalStock[0].daysLeft ?? "?"} días de stock)`);
    }
    if (ctx.todayCritical > 0) {
      items.push(`✅ Completar ${ctx.todayCritical} tarea${ctx.todayCritical > 1 ? "s" : ""} crítica${ctx.todayCritical > 1 ? "s" : ""} del día`);
    }
    if (ctx.salesGrowthWeekly < -20) {
      items.push(`📉 Activar estrategia comercial (ventas -${Math.abs(ctx.salesGrowthWeekly).toFixed(0)}% esta semana)`);
    }
    if (items.length === 0) {
      if (ctx.overdueTasks > 0) items.push(`📋 Revisar ${ctx.overdueTasks} tareas vencidas`);
      if (ctx.goalsLate > 0) items.push(`🎯 Revisar progreso de metas atrasadas`);
      if (items.length === 0) items.push(`🟢 Sin urgencias críticas — buen momento para avanzar metas de largo plazo`);
    }

    const content = items.length > 1
      ? `Tenés ${items.length} cosas que requieren tu atención hoy:\n${items.join("\n")}`
      : `Tu prioridad principal de hoy: ${items[0]}`;

    return {
      questionId: "prioridad_hoy",
      content,
      recommendations: generateRecommendations(ctx).slice(0, 4),
    };
  },

  // ── ¿Qué se vende más? ──────────────────────────────────
  mejores_productos(ctx) {
    if (ctx.topProducts.length === 0) {
      return {
        questionId: "mejores_productos",
        content: "No hay datos de ventas en los últimos 30 días. Registrá tus primeras ventas para ver estadísticas.",
      };
    }

    const top3 = ctx.topProducts.slice(0, 3);
    const totalRev = ctx.thirtyDayRevenue;
    let content = `Tus ${top3.length} productos más vendidos en los últimos 30 días:\n`;
    top3.forEach((p, i) => {
      const pctShare = totalRev > 0 ? ((p.revenue / totalRev) * 100).toFixed(0) : "?";
      content += `\n${i + 1}. ${p.name} — ${fmt(p.revenue)} (${pctShare}% del total) · ${p.qty} u. · ${p.velocity.toFixed(1)} u/día`;
    });

    const lowStock = ctx.criticalStock.filter((c) => top3.some((t) => t.id === c.id));
    if (lowStock.length > 0) {
      content += `\n\n⚠️ Atención: ${lowStock.map((l) => l.name).join(", ")} está en stock crítico. Prioridad de reposición.`;
    }

    return {
      questionId: "mejores_productos",
      content,
      metrics: top3.map((p, i) => ({
        label: `#${i + 1} ${p.name}`,
        value: fmt(p.revenue),
        sub: `${p.qty} u. · ${p.velocity.toFixed(1)} u/día`,
        color: i === 0 ? "text-amber-400" : "text-foreground",
      })),
    };
  },

  // ── ¿Qué stock repongo? ─────────────────────────────────
  stock_reponer(ctx) {
    const urgentCount = ctx.outOfStock.length + ctx.criticalStock.length;
    if (urgentCount === 0) {
      return {
        questionId: "stock_reponer",
        content: "✅ Todos tus productos tienen stock aceptable en este momento. Monitoreá el inventario regularmente para anticiparte.",
      };
    }

    let content = "";
    if (ctx.outOfStock.length > 0) {
      content += `🔴 AGOTADOS (orderá ya):\n`;
      ctx.outOfStock.forEach((p) => {
        content += `• ${p.name}${p.supplier ? ` — contactar: ${p.supplier}` : ""}\n`;
      });
    }
    if (ctx.criticalStock.length > 0) {
      content += `\n⚠️ CRÍTICOS (orderá esta semana):\n`;
      ctx.criticalStock.slice(0, 4).forEach((p) => {
        content += `• ${p.name}: ~${p.daysLeft ?? "?"} días de stock (${p.stock} u.)\n`;
      });
    }

    return {
      questionId: "stock_reponer",
      content: content.trim(),
      metrics: [
        { label: "Agotados", value: String(ctx.outOfStock.length), color: ctx.outOfStock.length > 0 ? "text-red-400" : "text-muted-foreground" },
        { label: "Stock crítico", value: String(ctx.criticalStock.length), color: ctx.criticalStock.length > 0 ? "text-amber-400" : "text-muted-foreground" },
        { label: "Total productos", value: String(ctx.totalProducts) },
      ],
      recommendations: generateRecommendations(ctx).filter((r) => r.category === "stock").slice(0, 3),
    };
  },

  // ── ¿Cómo van mis metas? ────────────────────────────────
  metas_cumpliendo(ctx) {
    if (ctx.goalsSummary.length === 0) {
      return {
        questionId: "metas_cumpliendo",
        content: "No tenés metas configuradas. Creá tus primeras metas para que pueda ayudarte a hacerles seguimiento.",
        recommendations: [{ id: "crear-meta", category: "metas" as const, icon: "🎯", title: "Crear primera meta", body: "Definir una meta mensual de ventas como punto de partida.", why: "Sin metas no hay dirección", impact: "alto" as const, urgency: "hoy" as const, compositeScore: 80, actionHref: "/goals", actionLabel: "Crear meta", canAutomate: false }],
      };
    }

    const on  = ctx.goalsOnTrack;
    const late = ctx.goalsLate + ctx.goalsCritical;
    const done = ctx.goalsCompleted;

    let content = `Tenés ${ctx.goalsSummary.length} meta${ctx.goalsSummary.length > 1 ? "s" : ""} activa${ctx.goalsSummary.length > 1 ? "s" : ""}:\n`;
    if (on > 0)   content += `✅ ${on} en camino\n`;
    if (late > 0) content += `🚨 ${late} atrasada${late > 1 ? "s" : ""} — requieren acción\n`;
    if (done > 0) content += `🏆 ${done} completada${done > 1 ? "s" : ""}\n`;

    content += "\nDetalle:\n";
    ctx.goalsSummary.slice(0, 5).forEach((g) => {
      const statusEmoji = g.status === "completada" ? "🏆" : g.status === "en_camino" ? "✅" : g.status === "atrasada" ? "⚠️" : "🚨";
      content += `${statusEmoji} ${g.title}: ${g.progress}%${g.daysLeft !== null ? ` (${g.daysLeft}d restantes)` : ""}\n`;
    });

    return {
      questionId: "metas_cumpliendo",
      content: content.trim(),
      metrics: [
        { label: "En camino", value: String(on), color: on > 0 ? "text-emerald-400" : "text-muted-foreground" },
        { label: "Atrasadas", value: String(late), color: late > 0 ? "text-red-400" : "text-muted-foreground" },
        { label: "Completadas", value: String(done), color: done > 0 ? "text-purple-400" : "text-muted-foreground" },
      ],
      recommendations: generateRecommendations(ctx).filter((r) => r.category === "metas").slice(0, 3),
    };
  },

  // ── ¿Qué tareas son urgentes? ───────────────────────────
  tareas_importantes(ctx) {
    const total = ctx.todayTasks;
    const done  = ctx.todayDone;
    const crit  = ctx.todayCritical;

    let content = "";
    if (total === 0) {
      content = "No tenés tareas programadas para hoy.";
      if (ctx.overdueTasks > 0) {
        content += ` Sin embargo, tenés ${ctx.overdueTasks} tareas vencidas de días anteriores que podrías revisar.`;
      }
    } else {
      content = `Hoy tenés ${total} tarea${total > 1 ? "s" : ""}: ${done} completada${done > 1 ? "s" : ""}, ${total - done} pendiente${total - done > 1 ? "s" : ""}.`;
      if (crit > 0) {
        content += ` ⚡ ${crit} son críticas o urgentes — priorizalas antes de todo.`;
      }
    }

    if (ctx.overdueTasks > 0) {
      content += `\n\nAdemás tenés ${ctx.overdueTasks} tareas vencidas. Revisalas hoy para no acumular deuda.`;
    }

    return {
      questionId: "tareas_importantes",
      content,
      metrics: [
        { label: "Hoy pendientes", value: String(total - done), color: (total - done) > 0 ? "text-amber-400" : "text-emerald-400" },
        { label: "Críticas", value: String(crit), color: crit > 0 ? "text-red-400" : "text-muted-foreground" },
        { label: "Vencidas", value: String(ctx.overdueTasks), color: ctx.overdueTasks > 0 ? "text-red-400" : "text-muted-foreground" },
        { label: "Completadas hoy", value: String(done), color: done > 0 ? "text-emerald-400" : "text-muted-foreground" },
      ],
    };
  },

  // ── ¿Cuál es mi mejor día? ──────────────────────────────
  mejor_dia(ctx) {
    if (ctx.bestDayOfWeek === null) {
      return {
        questionId: "mejor_dia",
        content: "Necesito más datos de ventas para detectar patrones por día de la semana. Registrá ventas por algunos días más.",
      };
    }

    const best  = ctx.bestDayOfWeek;
    const worst = ctx.worstDayOfWeek;

    const bestRev  = ctx.dayOfWeekRevenue[best];
    const worstRev = worst !== null ? ctx.dayOfWeekRevenue[worst] : 0;

    let content = `Tu mejor día de ventas es el **${DAY_LABELS[best]}** con ${fmt(bestRev)} promedio de ingresos.`;
    if (worst !== null && worst !== best) {
      content += ` El ${DAY_LABELS[worst]} es el más flojo (${fmt(worstRev)}).`;
    }
    content += `\n\nEstrategia: publicá contenido el día anterior al ${DAY_LABELS[best]} para generar expectativa, y asegurate de tener stock disponible ese día.`;
    if (worst !== null) {
      content += ` Para los ${DAY_LABELS[worst]}s, programá actividad proactiva (ofertas, seguimiento de clientes, recordatorios).`;
    }

    const nonZeroDays = ctx.dayOfWeekRevenue.map((r, i) => ({ day: i, rev: r })).filter((d) => d.rev > 0);

    return {
      questionId: "mejor_dia",
      content,
      metrics: nonZeroDays.map((d) => ({
        label: DAY_LABELS[d.day].slice(0, 3),
        value: fmt(d.rev),
        color: d.day === best ? "text-amber-400" : d.day === worst ? "text-red-400" : undefined,
      })),
    };
  },

  // ── ¿Cómo está mi contenido? ────────────────────────────
  como_contenido(ctx) {
    const contentGoal = ctx.goalsSummary.find((g) => g.category === "contenido");
    if (!contentGoal) {
      return {
        questionId: "como_contenido",
        content: "No tenés una meta de contenido configurada. Creá una para hacerle seguimiento a tu estrategia de publicaciones.",
        recommendations: [{ id: "meta-contenido", category: "contenido" as const, icon: "🎬", title: "Crear meta de contenido", body: "Definir cuántos reels o publicaciones querés hacer por semana/mes.", why: "Sin meta no hay seguimiento", impact: "medio" as const, urgency: "esta_semana" as const, compositeScore: 60, actionHref: "/goals", actionLabel: "Crear meta", canAutomate: false }],
      };
    }

    const content = `Tu meta de contenido "${contentGoal.title}" está al ${contentGoal.progress}%${contentGoal.daysLeft !== null ? ` con ${contentGoal.daysLeft} días restantes` : ""}.
    
${contentGoal.progress >= 80 ? "🏆 Excelente ritmo de publicaciones." : contentGoal.progress >= 50 ? "⚠️ Ritmo moderado — acelerá para cumplir la meta." : "🚨 Ritmo bajo — necesitás grabar contenido esta semana."}

Tip: grabá en batch (varios reels en una sesión) para ser más eficiente. El mejor momento para publicar coincide con tu mejor día de ventas (${ctx.bestDayOfWeek !== null ? DAY_LABELS[ctx.bestDayOfWeek] : "revisar KPIs"}).`;

    return {
      questionId: "como_contenido",
      content,
      metrics: [{ label: contentGoal.title, value: `${contentGoal.progress}%`, color: contentGoal.progress >= 80 ? "text-emerald-400" : contentGoal.progress >= 50 ? "text-amber-400" : "text-red-400" }],
    };
  },

  // ── Resumen del negocio ─────────────────────────────────
  resumen_negocio(ctx) {
    const insights = generateInsights(ctx);
    const recs     = generateRecommendations(ctx);

    let content = `**Makako OS — Estado actual del negocio**\n\n`;
    content += `📊 **Ventas**: ${fmt(ctx.monthRevenue)} este mes (proyección: ${fmt(ctx.projectedMonthRevenue)})\n`;
    content += `📦 **Inventario**: ${ctx.outOfStock.length} agotados, ${ctx.criticalStock.length} críticos\n`;
    content += `🎯 **Metas**: ${ctx.goalsOnTrack} en camino, ${ctx.goalsLate + ctx.goalsCritical} atrasadas\n`;
    content += `✅ **Agenda**: ${ctx.todayCritical} tareas críticas hoy, ${ctx.overdueTasks} vencidas\n`;
    content += `\n**Score del sistema: ${ctx.systemScore}/100** ${ctx.systemScore >= 80 ? "✅" : ctx.systemScore >= 60 ? "⚠️" : "🚨"}`;

    return {
      questionId: "resumen_negocio",
      content,
      insights: insights.slice(0, 4),
      recommendations: recs.slice(0, 4),
      metrics: [
        { label: "Score", value: `${ctx.systemScore}/100`, color: ctx.systemScore >= 80 ? "text-emerald-400" : ctx.systemScore >= 60 ? "text-amber-400" : "text-red-400" },
        { label: "Mes actual", value: fmt(ctx.monthRevenue), color: "text-emerald-400" },
        { label: "Stock OK", value: String(ctx.totalProducts - ctx.outOfStock.length - ctx.criticalStock.length), color: "text-primary" },
        { label: "Tareas hoy", value: String(ctx.todayTasks - ctx.todayDone), color: ctx.todayCritical > 0 ? "text-amber-400" : "text-muted-foreground" },
      ],
    };
  },

  // ── Flujo de caja ────────────────────────────────────────
  flujo_caja(ctx) {
    const content = `**Análisis de flujo de ventas**\n\nEsta semana: ${fmt(ctx.weekRevenue)} · Semana anterior: ${fmt(ctx.prevWeekRevenue)}\nPromedio diario (30d): ${fmt(ctx.avgDailyRevenue)}\nEste mes: ${fmt(ctx.monthRevenue)}\n\n${ctx.salesGrowthWeekly > 0 ? `📈 Tendencia positiva: +${ctx.salesGrowthWeekly.toFixed(0)}% vs. semana anterior.` : `📉 Tendencia negativa: ${ctx.salesGrowthWeekly.toFixed(0)}% vs. semana anterior. Revisá el plan de acción.`}`;

    return {
      questionId: "flujo_caja",
      content,
      metrics: [
        { label: "Hoy", value: fmt(ctx.todaySalesRevenue), color: "text-emerald-400" },
        { label: "Esta semana", value: fmt(ctx.weekRevenue) },
        { label: "Este mes", value: fmt(ctx.monthRevenue) },
        { label: "Promedio/día", value: fmt(ctx.avgDailyRevenue) },
      ],
    };
  },
};

// ─── Free-text parser ─────────────────────────────────────────

export function parseFreeText(text: string): QuestionId | null {
  const t = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (/\b(como voy|voy este mes|cuanto llevo|ingresos del mes|ventas del mes|mes actual|mensual|cuanto vendi)\b/.test(t)) return "como_voy_mes";
  if (/\b(prioridad|priorizo|que hago hoy|urgente|importante|empiezo|arrancar)\b/.test(t)) return "prioridad_hoy";
  if (/\b(mejor producto|mas vendido|top producto|rota mas|vende mas|se vende)\b/.test(t)) return "mejores_productos";
  if (/\b(stock|reponer|reposicion|inventario|agotado|quedarse sin|pedir)\b/.test(t)) return "stock_reponer";
  if (/\b(meta|objetivo|goal|avance|cumpliendo|como van mis)\b/.test(t)) return "metas_cumpliendo";
  if (/\b(tarea|agenda|pendiente|checklist|que tengo|hoy tengo)\b/.test(t)) return "tareas_importantes";
  if (/\b(mejor dia|que dia|dia de la semana|cuando vendo mas)\b/.test(t)) return "mejor_dia";
  if (/\b(resumen|estado|overview|todo junto|situacion|como esta el negocio)\b/.test(t)) return "resumen_negocio";
  if (/\b(contenido|reel|post|publicacion|instagram|tiktok|stories)\b/.test(t)) return "como_contenido";
  if (/\b(flujo|caja|cash flow|semana|semanal|semanas|esta semana)\b/.test(t)) return "flujo_caja";
  if (/\b(venta|vendido|ingresos|facture|gane)\b/.test(t)) return "como_voy_mes";

  return null;
}

// ─── Main AI function ─────────────────────────────────────────

export function askAI(questionId: QuestionId, ctx: BusinessContext): AIMessage {
  const handler = handlers[questionId] ?? handlers.resumen_negocio;
  const result  = handler(ctx);
  const q       = QUICK_QUESTIONS.find((q) => q.id === questionId);
  const now     = new Date().toISOString();

  return {
    id: `ai_${Date.now()}`,
    role: "assistant",
    timestamp: now,
    ...result,
  };
}

export function makeUserMessage(questionId: QuestionId): AIMessage {
  const q = QUICK_QUESTIONS.find((qq) => qq.id === questionId);
  return {
    id: `user_${Date.now()}`,
    role: "user",
    content: q?.label ?? questionId,
    questionId,
    timestamp: new Date().toISOString(),
  };
}
