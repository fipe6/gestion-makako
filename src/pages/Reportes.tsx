import { useState, useMemo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { buildContext } from "@/lib/ai/contextManager";
import { cn, formatCurrency, formatCurrencyCompact } from "@/lib/utils";
import { getFeedback } from "@/lib/feedbackStore";
import { getUsageStats } from "@/lib/usageTracker";
import {
  FileText, Copy, CheckCircle2, TrendingUp, TrendingDown,
  Package, Target, Calendar, BarChart2, Clock, Zap, AlertTriangle,
  ChevronDown, ChevronUp,
} from "lucide-react";
import { toast } from "@/lib/toast";

type ReportType = "diario" | "semanal" | "mensual";

export default function Reportes() {
  usePageTracking("reportes", "Reportes");
  const store = useStore();
  const [type, setType] = useState<ReportType>("semanal");
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState<string | null>("ventas");

  const ctx = useMemo(() => buildContext(store.products, store.sales, store.goals, store.tasks, store.movements), [store.products, store.sales, store.goals, store.tasks, store.movements]);

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];

  // ── Period data ────────────────────────────────────────────
  const periodSales = useMemo(() => {
    const cutoff = new Date(now);
    if (type === "diario") { cutoff.setHours(0, 0, 0, 0); }
    else if (type === "semanal") { cutoff.setDate(now.getDate() - 7); }
    else { cutoff.setDate(1); cutoff.setHours(0, 0, 0, 0); }
    return store.sales.filter((s) => new Date(s.date + "T12:00:00") >= cutoff);
  }, [store.sales, type, now]);

  const prevSales = useMemo(() => {
    const start = new Date(now);
    const end = new Date(now);
    if (type === "diario") {
      start.setDate(now.getDate() - 1); start.setHours(0, 0, 0, 0);
      end.setDate(now.getDate() - 1); end.setHours(23, 59, 59, 999);
    } else if (type === "semanal") {
      start.setDate(now.getDate() - 14); end.setDate(now.getDate() - 7);
    } else {
      start.setMonth(now.getMonth() - 1, 1); start.setHours(0, 0, 0, 0);
      end.setDate(0); end.setHours(23, 59, 59, 999);
    }
    return store.sales.filter((s) => { const d = new Date(s.date + "T12:00:00"); return d >= start && d <= end; });
  }, [store.sales, type, now]);

  const revenue = periodSales.reduce((s, v) => s + v.totalRevenue, 0);
  const profit  = periodSales.reduce((s, v) => s + v.profit, 0);
  const units   = periodSales.reduce((s, v) => s + v.quantity, 0);
  const margin  = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
  const prevRevenue = prevSales.reduce((s, v) => s + v.totalRevenue, 0);
  const growthPct = prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;

  // Top products this period
  const productMap = new Map<string, { name: string; units: number; revenue: number }>();
  periodSales.forEach((s) => {
    const e = productMap.get(s.productId) ?? { name: s.productName, units: 0, revenue: 0 };
    e.units += s.quantity; e.revenue += s.totalRevenue;
    productMap.set(s.productId, e);
  });
  const topProducts = [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  // Stock summary
  const totalStock = store.products.reduce((s, p) => s + p.stock, 0);
  const critStock  = store.products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
  const outStock   = store.products.filter((p) => p.stock === 0);

  // Goals
  const activeGoals = store.goals.filter((g) => g.status !== "completada" && g.status !== "cancelada");
  const completedGoals = store.goals.filter((g) => g.status === "completada");

  // Tasks
  const pendingTasks  = store.tasks.filter((t) => t.status === "pendiente" || t.status === "en_progreso");
  const doneTasks     = store.tasks.filter((t) => t.status === "completada");

  // Feedback unresolved
  const openFeedback  = getFeedback().filter((f) => f.status === "pendiente" || f.status === "en_revision");

  // Usage
  const usage = getUsageStats();

  // Period labels
  const PERIOD_LABELS: Record<ReportType, string> = {
    diario: "Hoy — " + now.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }),
    semanal: "Últimos 7 días",
    mensual: now.toLocaleDateString("es-AR", { month: "long", year: "numeric" }),
  };

  // ── Text report generator ──────────────────────────────────
  function generateText(): string {
    const sep = "─".repeat(40);
    const lines: string[] = [
      `REPORTE ${type.toUpperCase()} — MAKAKO OS`,
      PERIOD_LABELS[type],
      sep,
      "",
      "📊 VENTAS",
      `  Ingresos: ${formatCurrency(revenue)}${growthPct !== null ? ` (${growthPct > 0 ? "+" : ""}${growthPct}% vs período anterior)` : ""}`,
      `  Utilidad: ${formatCurrency(profit)} · Margen: ${margin}%`,
      `  Unidades: ${units} · Transacciones: ${periodSales.length}`,
      "",
    ];

    if (topProducts.length > 0) {
      lines.push("🏆 TOP PRODUCTOS");
      topProducts.forEach((p, i) => {
        lines.push(`  ${i + 1}. ${p.name} — ${formatCurrency(p.revenue)} (${p.units} u.)`);
      });
      lines.push("");
    }

    lines.push("📦 INVENTARIO");
    lines.push(`  Stock total: ${totalStock} unidades`);
    if (outStock.length > 0) lines.push(`  ⚠ Agotados (${outStock.length}): ${outStock.map((p) => p.name).join(", ")}`);
    if (critStock.length > 0) lines.push(`  ⚡ Stock crítico (${critStock.length}): ${critStock.map((p) => p.name).join(", ")}`);
    lines.push("");

    if (activeGoals.length > 0) {
      lines.push("🎯 METAS ACTIVAS");
      activeGoals.forEach((g) => {
        const pct = g.targetValue > 0 ? Math.round((g.currentValue / g.targetValue) * 100) : 0;
        lines.push(`  • ${g.title}: ${pct}% (${g.currentValue.toLocaleString()} / ${g.targetValue.toLocaleString()} ${g.unit})`);
      });
      lines.push("");
    }

    lines.push("✅ TAREAS");
    lines.push(`  Pendientes: ${pendingTasks.length} · Completadas: ${doneTasks.length}`);
    lines.push("");

    if (openFeedback.length > 0) {
      lines.push("📝 MEJORAS PENDIENTES");
      lines.push(`  ${openFeedback.length} items en feedback operativo`);
      lines.push("");
    }

    lines.push(sep);
    lines.push(`Generado por Makako OS · ${new Date().toLocaleString("es-AR")}`);
    return lines.join("\n");
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(generateText());
      setCopied(true);
      toast.success("Reporte copiado al portapapeles");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  function toggle(key: string) { setExpanded((e) => (e === key ? null : key)); }

  const Section = ({ id, icon, title, children }: { id: string; icon: React.ReactNode; title: string; children: React.ReactNode }) => (
    <div className="bg-card border border-border rounded-2xl overflow-hidden mb-3">
      <button onClick={() => toggle(id)} className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-secondary/40 transition-colors">
        <div className="flex items-center gap-2.5">
          <span className="text-muted-foreground">{icon}</span>
          <span className="text-sm font-semibold">{title}</span>
        </div>
        {expanded === id ? <ChevronUp size={14} className="text-muted-foreground" /> : <ChevronDown size={14} className="text-muted-foreground" />}
      </button>
      {expanded === id && <div className="px-4 pb-4 border-t border-border/50 pt-3">{children}</div>}
    </div>
  );

  const Stat = ({ label, value, sub, up }: { label: string; value: string; sub?: string; up?: boolean | null }) => (
    <div>
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <div className="flex items-center gap-1.5">
        <p className="text-base font-bold">{value}</p>
        {up !== undefined && up !== null && (
          up ? <TrendingUp size={12} className="text-emerald-400" /> : <TrendingDown size={12} className="text-red-400" />
        )}
      </div>
      {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <FileText size={20} className="text-primary" />Reportes
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Resúmenes automáticos del negocio</p>
          </div>
          <button
            onClick={handleCopy}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-95",
              copied
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : "bg-secondary border-border text-foreground"
            )}
          >
            {copied ? <CheckCircle2 size={13} /> : <Copy size={13} />}
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>

        {/* Period selector */}
        <div className="flex bg-secondary rounded-xl p-1 gap-1">
          {(["diario", "semanal", "mensual"] as ReportType[]).map((t) => (
            <button key={t} onClick={() => setType(t)}
              className={cn("flex-1 py-2 rounded-lg text-xs font-medium transition-all capitalize",
                type === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}>
              {t === "diario" ? "Hoy" : t === "semanal" ? "Semana" : "Mes"}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-2">
        {/* Period label */}
        <p className="text-xs text-muted-foreground mb-3 capitalize">{PERIOD_LABELS[type]}</p>

        {/* Hero KPIs */}
        <div className="bg-card border border-border rounded-2xl p-4 mb-3">
          <div className="grid grid-cols-3 gap-4 mb-3">
            <Stat label="Ingresos" value={formatCurrencyCompact(revenue)} up={growthPct !== null ? growthPct >= 0 : null} />
            <Stat label="Utilidad" value={formatCurrencyCompact(profit)} sub={`${margin}% margen`} />
            <Stat label="Unidades" value={String(units)} sub={`${periodSales.length} ventas`} />
          </div>
          {growthPct !== null && (
            <div className={cn("flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg",
              growthPct >= 0 ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
            )}>
              {growthPct >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {growthPct > 0 ? "+" : ""}{growthPct}% vs período anterior
              {prevRevenue > 0 && <span className="text-muted-foreground ml-1">({formatCurrencyCompact(prevRevenue)})</span>}
            </div>
          )}
        </div>

        {/* Expandable sections */}
        <Section id="ventas" icon={<BarChart2 size={14} />} title="Detalle de ventas">
          {topProducts.length === 0 ? (
            <p className="text-xs text-muted-foreground">Sin ventas en este período</p>
          ) : (
            <div className="space-y-3">
              {topProducts.map((p, i) => {
                const pct = revenue > 0 ? Math.round((p.revenue / revenue) * 100) : 0;
                return (
                  <div key={p.name}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-muted-foreground/60 w-4 flex-shrink-0">#{i+1}</span>
                        <p className="text-xs font-medium truncate">{p.name}</p>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0 ml-2">
                        <span className="text-xs text-muted-foreground">{p.units} u.</span>
                        <span className="text-xs font-semibold text-emerald-400">{formatCurrencyCompact(p.revenue)}</span>
                      </div>
                    </div>
                    <div className="h-1 bg-secondary rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500/60 rounded-full progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        <Section id="stock" icon={<Package size={14} />} title={`Inventario · ${totalStock} u.`}>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Productos activos</span>
              <span className="font-semibold">{store.products.length}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Stock total</span>
              <span className="font-semibold">{totalStock} u.</span>
            </div>
            {outStock.length > 0 && (
              <div className="mt-2 p-2.5 bg-red-500/10 border border-red-500/20 rounded-xl">
                <p className="text-xs font-semibold text-red-400 mb-1">Agotados ({outStock.length})</p>
                {outStock.map((p) => <p key={p.id} className="text-xs text-red-400/80">• {p.name}</p>)}
              </div>
            )}
            {critStock.length > 0 && (
              <div className="mt-2 p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                <p className="text-xs font-semibold text-amber-400 mb-1">Stock crítico ({critStock.length})</p>
                {critStock.map((p) => <p key={p.id} className="text-xs text-amber-400/80">• {p.name} — {p.stock} u. (mín {p.minStock})</p>)}
              </div>
            )}
            {outStock.length === 0 && critStock.length === 0 && (
              <div className="flex items-center gap-2 text-emerald-400 text-xs mt-1">
                <CheckCircle2 size={12} />Stock en buen estado
              </div>
            )}
          </div>
        </Section>

        <Section id="metas" icon={<Target size={14} />} title={`Metas · ${activeGoals.length} activas`}>
          {activeGoals.length === 0 ? (
            <p className="text-xs text-muted-foreground">Sin metas activas</p>
          ) : (
            <div className="space-y-3">
              {activeGoals.map((g) => {
                const pct = g.targetValue > 0 ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
                const isLate = g.status === "atrasada" || g.status === "critica";
                return (
                  <div key={g.id}>
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-medium truncate flex-1 mr-2">{g.title}</p>
                      <span className={cn("text-xs font-bold", isLate ? "text-red-400" : pct >= 75 ? "text-emerald-400" : "text-primary")}>{pct}%</span>
                    </div>
                    <div className="h-1 bg-secondary rounded-full overflow-hidden">
                      <div className={cn("h-full rounded-full progress-fill", isLate ? "bg-red-500" : pct >= 75 ? "bg-emerald-500" : "bg-primary")} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{g.currentValue.toLocaleString()} / {g.targetValue.toLocaleString()} {g.unit}</p>
                  </div>
                );
              })}
              {completedGoals.length > 0 && (
                <div className="flex items-center gap-2 text-emerald-400 text-xs pt-1 border-t border-border/50">
                  <CheckCircle2 size={12} />{completedGoals.length} meta{completedGoals.length > 1 ? "s" : ""} completada{completedGoals.length > 1 ? "s" : ""}
                </div>
              )}
            </div>
          )}
        </Section>

        <Section id="tareas" icon={<Calendar size={14} />} title={`Agenda · ${pendingTasks.length} pendientes`}>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Pendientes</span>
              <span className="font-semibold text-amber-400">{pendingTasks.length}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Completadas</span>
              <span className="font-semibold text-emerald-400">{doneTasks.length}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Total</span>
              <span className="font-semibold">{store.tasks.length}</span>
            </div>
          </div>
        </Section>

        <Section id="uso" icon={<Zap size={14} />} title="Uso del sistema">
          {usage.entries.length === 0 ? (
            <p className="text-xs text-muted-foreground">Sin datos de uso registrados aún</p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground mb-2">Módulos más visitados</p>
              {[...usage.entries].sort((a, b) => b.visits - a.visits).slice(0, 5).map((e) => (
                <div key={e.module} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{e.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground/60">{e.totalMinutes > 0 ? `${e.totalMinutes}min` : ""}</span>
                    <span className="font-semibold">{e.visits} visitas</span>
                  </div>
                </div>
              ))}
              <div className="flex justify-between text-xs pt-1 border-t border-border/50 text-muted-foreground">
                <span>Sesiones totales</span>
                <span className="font-semibold">{usage.totalSessions}</span>
              </div>
            </div>
          )}
        </Section>

        {openFeedback.length > 0 && (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-amber-500/5 border border-amber-500/20 rounded-xl mb-3">
            <AlertTriangle size={13} className="text-amber-400" />
            <p className="text-xs text-amber-400">{openFeedback.length} mejora{openFeedback.length > 1 ? "s" : ""} pendiente{openFeedback.length > 1 ? "s" : ""} en Feedback Operativo</p>
            <a href="/feedback" className="ml-auto text-xs text-amber-400 font-semibold">Ver →</a>
          </div>
        )}

        {/* Export note */}
        <div className="flex items-center gap-2 px-3 py-2.5 bg-primary/5 border border-primary/20 rounded-xl">
          <Copy size={12} className="text-primary" />
          <p className="text-xs text-muted-foreground">Tocá <span className="font-semibold text-foreground">Copiar</span> para compartir el reporte por WhatsApp o email</p>
        </div>
      </div>
    </div>
  );
}
