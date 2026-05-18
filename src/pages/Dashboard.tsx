import { useState, useMemo, memo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, formatCurrency, formatCurrencyCompact, formatDate } from "@/lib/utils";
import { getStockDaysRemaining, getStockAlert, computeGoalProgress, GOAL_CATEGORY_ICONS } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/supabase";
import StockBadge from "@/components/StockBadge";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  TrendingUp, Package, ShoppingCart, AlertTriangle, Loader2,
  DollarSign, BarChart2, ArrowUpRight, Target, Calendar,
  CheckCircle2, Clock, Brain, Zap, ChevronRight,
} from "lucide-react";
import { getDaysInMonth } from "date-fns";

type Period = "7d" | "30d" | "mes" | "todo";

const PERIOD_LABELS: Record<Period, string> = {
  "7d": "7 días", "30d": "30 días", mes: "Este mes", todo: "Todo",
};

export default function Dashboard() {
  usePageTracking("dashboard", "Control de gestión");
  const { products, movements, sales, goals, tasks, loading } = useStore();
  const [period, setPeriod] = useState<Period>("30d");

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];

  const filteredSales = useMemo(() => {
    const cutoff = new Date();
    if (period === "7d") cutoff.setDate(now.getDate() - 7);
    else if (period === "30d") cutoff.setDate(now.getDate() - 30);
    else if (period === "mes") { cutoff.setDate(1); cutoff.setHours(0, 0, 0, 0); }
    else return sales;
    return sales.filter((s) => new Date(s.date + "T12:00:00") >= cutoff);
  }, [sales, period]);

  // ── KPIs ───────────────────────────────────────────────────
  const totalRevenue = filteredSales.reduce((s, v) => s + v.totalRevenue, 0);
  const totalProfit  = filteredSales.reduce((s, v) => s + v.profit, 0);
  const totalUnits   = filteredSales.reduce((s, v) => s + v.quantity, 0);
  const totalSalesCount = filteredSales.length;
  const avgMargin = totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 100) : 0;

  const totalStock  = products.reduce((s, p) => s + p.stock, 0);
  const soldOutCount  = products.filter((p) => p.stock === 0).length;
  const criticalCount = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;

  // Today
  const todaySales   = sales.filter((s) => s.date === todayStr);
  const todayRevenue = todaySales.reduce((s, v) => s + v.totalRevenue, 0);
  const todayProfit  = todaySales.reduce((s, v) => s + v.profit, 0);

  // ── Weekly progress (last 7 days) ─────────────────────────
  const weekData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const ds = d.toISOString().split("T")[0];
      const daySales = sales.filter((s) => s.date === ds);
      const rev = daySales.reduce((s, v) => s + v.totalRevenue, 0);
      days.push({
        dateStr: ds,
        label: d.toLocaleDateString("es-AR", { weekday: "short" }).slice(0, 2).toUpperCase(),
        isToday: ds === todayStr,
        revenue: rev,
        hasSales: rev > 0,
      });
    }
    return days;
  }, [sales, todayStr]);

  const weekMax = Math.max(...weekData.map((d) => d.revenue), 1);
  const weekTotal = weekData.reduce((s, d) => s + d.revenue, 0);
  const weekDaysWithSales = weekData.filter((d) => d.hasSales).length;

  // ── Chart ──────────────────────────────────────────────────
  const chartDays = period === "7d" ? 7 : period === "30d" ? 30 : period === "mes" ? now.getDate() : 30;
  const chartData = useMemo(() => {
    const days = [];
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(now); d.setDate(now.getDate() - i);
      const ds = d.toISOString().split("T")[0];
      const daySales = sales.filter((s) => s.date === ds);
      days.push({
        date: ds,
        label: d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" }),
        ventas: daySales.reduce((s, v) => s + v.totalRevenue, 0),
        utilidad: daySales.reduce((s, v) => s + v.profit, 0),
      });
    }
    return days;
  }, [sales, chartDays]);

  const hasChartData = chartData.some((d) => d.ventas > 0);

  // ── Goals (top 4 active) ──────────────────────────────────
  const activeGoals = useMemo(() =>
    goals
      .filter((g) => g.status !== "completada" && g.status !== "atrasada")
      .sort((a, b) => {
        const order = { critica: 0, urgente: 0, alta: 0, media: 1, baja: 2 };
        return (order[a.priority as keyof typeof order] ?? 1) - (order[b.priority as keyof typeof order] ?? 1);
      })
      .slice(0, 4),
  [goals]);

  const overdueGoals = goals.filter((g) => g.status === "atrasada" || g.status === "critica").length;

  // ── Tasks summary ─────────────────────────────────────────
  const pendingTasks = tasks.filter((t) => t.status === "pendiente" || t.status === "en_progreso");
  const criticalTasks = pendingTasks.filter((t) => t.priority === "critica" || t.priority === "urgente");

  // ── Top products ──────────────────────────────────────────
  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; units: number; revenue: number; profit: number }>();
    filteredSales.forEach((s) => {
      const ex = map.get(s.productId) ?? { name: s.productName, units: 0, revenue: 0, profit: 0 };
      map.set(s.productId, { name: s.productName, units: ex.units + s.quantity, revenue: ex.revenue + s.totalRevenue, profit: ex.profit + s.profit });
    });
    return [...map.values()].sort((a, b) => b.units - a.units).slice(0, 5);
  }, [filteredSales]);

  const maxUnits = topProducts[0]?.units ?? 1;

  // ── Critical stock ────────────────────────────────────────
  const criticalProducts = useMemo(() =>
    products
      .map((p) => ({ product: p, days: getStockDaysRemaining(p, movements) }))
      .filter(({ product }) => product.stock <= product.minStock || product.stock === 0)
      .sort((a, b) => (a.product.stock === 0 ? -1 : b.product.stock === 0 ? 1 : (a.days ?? 999) - (b.days ?? 999)))
      .slice(0, 5),
  [products, movements]);

  const recentSales = sales.slice(0, 6);

  // ── Month projection ─────────────────────────────────────
  const monthStr = now.toISOString().slice(0, 7);
  const totalDaysInMonth = getDaysInMonth(now);
  const elapsedDays = now.getDate();
  const monthSales = sales.filter((s) => s.date.startsWith(monthStr));
  const monthRevenue = monthSales.reduce((s, v) => s + v.totalRevenue, 0);
  const dailyRate = elapsedDays > 0 ? monthRevenue / elapsedDays : 0;
  const monthProjection = Math.round(dailyRate * totalDaysInMonth);

  const salesGoalTarget = goals
    .filter((g) => g.category === "ventas" && g.status !== "completada")
    .sort((a, b) => b.targetValue - a.targetValue)[0]?.targetValue ?? 0;
  const goalPct = salesGoalTarget > 0 ? Math.min(100, Math.round((monthRevenue / salesGoalTarget) * 100)) : 0;

  return (
    <div className="page-transition pb-6">
      {/* ── Header ── */}
      <div className="px-4 pt-5 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Control de gestión</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isSupabaseConfigured ? (
              loading
                ? <span className="flex items-center gap-1"><Loader2 size={10} className="animate-spin" />Sincronizando...</span>
                : <span className="text-emerald-400/80">● En vivo · Supabase</span>
            ) : (
              <span className="text-amber-400/80">◎ Solo local</span>
            )}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Hoy</p>
          <p className="text-lg font-bold text-emerald-400">{formatCurrencyCompact(todayRevenue)}</p>
          <p className="text-xs text-primary">+{formatCurrencyCompact(todayProfit)} util.</p>
        </div>
      </div>

      {/* ── Quick access: KPIs + Insights ── */}
      <div className="px-4 mb-3 flex gap-2">
        <a href="/kpis"
          className="flex-1 flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-xl px-3 py-2.5 hover:bg-primary/15 transition-colors">
          <BarChart2 size={14} className="text-primary flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-primary">KPIs</p>
            <p className="text-[10px] text-muted-foreground">Métricas detalladas</p>
          </div>
          <ChevronRight size={12} className="text-primary/50 ml-auto flex-shrink-0" />
        </a>
        <a href="/insights"
          className="flex-1 flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 rounded-xl px-3 py-2.5 hover:bg-indigo-500/15 transition-colors">
          <Brain size={14} className="text-indigo-400 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-indigo-400">Insights</p>
            <p className="text-[10px] text-muted-foreground">Análisis estratégico</p>
          </div>
          <ChevronRight size={12} className="text-indigo-400/50 ml-auto flex-shrink-0" />
        </a>
      </div>

      {/* ── Month projection strip ── */}
      {monthRevenue > 0 && (
        <div className="mx-4 mb-4 bg-card border border-border rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <Zap size={11} className="text-primary" />Proyección del mes
            </p>
            <p className="text-xs text-muted-foreground">Día {elapsedDays}/{totalDaysInMonth}</p>
          </div>
          <div className="flex items-center justify-between gap-3 mb-2">
            <div>
              <p className="text-[10px] text-muted-foreground">Acumulado</p>
              <p className="text-lg font-bold text-emerald-400">{formatCurrencyCompact(monthRevenue)}</p>
            </div>
            <div className="flex-1 flex justify-center">
              <ArrowUpRight size={16} className="text-muted-foreground/30" />
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground">Proyectado</p>
              <p className={cn("text-lg font-bold", salesGoalTarget > 0 && monthProjection >= salesGoalTarget ? "text-emerald-400" : "text-foreground")}>
                {formatCurrencyCompact(monthProjection)}
              </p>
            </div>
          </div>
          {salesGoalTarget > 0 && (
            <>
              <div className="h-1.5 bg-secondary rounded-full overflow-hidden mb-1">
                <div
                  className={cn("h-full rounded-full progress-fill",
                    goalPct >= 100 ? "bg-emerald-400" : goalPct >= 60 ? "bg-primary" : goalPct >= 30 ? "bg-amber-400" : "bg-red-400"
                  )}
                  style={{ width: `${goalPct}%` }}
                />
              </div>
              <p className="text-[10px] text-muted-foreground">
                {goalPct}% de meta {formatCurrencyCompact(salesGoalTarget)}
                {monthProjection >= salesGoalTarget
                  ? " · ✓ En camino"
                  : ` · Faltan ${formatCurrencyCompact(salesGoalTarget - monthProjection)} proyectados`}
              </p>
            </>
          )}
        </div>
      )}

      {/* ── Period filter ── */}
      <div className="px-4 mb-4">
        <div className="flex bg-secondary rounded-xl p-1 gap-1">
          {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
            <button key={p} onClick={() => setPeriod(p)}
              className={cn("flex-1 py-1.5 rounded-lg text-xs font-medium transition-all",
                period === p ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}>
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
      </div>

      {/* ── KPI grid ── */}
      <div className="px-4 grid grid-cols-2 gap-2.5 mb-4">
        <KpiCard label="Ventas" value={formatCurrencyCompact(totalRevenue)} sub={`${totalSalesCount} transacciones`} icon={<DollarSign size={15} />} color="emerald" />
        <KpiCard label="Utilidad" value={formatCurrencyCompact(totalProfit)} sub={`${avgMargin}% margen`} icon={<TrendingUp size={15} />} color="primary" />
        <KpiCard label="Unidades" value={String(totalUnits)} sub="vendidas" icon={<ShoppingCart size={15} />} color="blue" />
        <KpiCard
          label="Stock"
          value={String(totalStock)}
          sub={soldOutCount > 0 ? `${soldOutCount} agotados` : criticalCount > 0 ? `${criticalCount} críticos` : "OK"}
          icon={<Package size={15} />}
          color={soldOutCount > 0 ? "red" : criticalCount > 0 ? "amber" : "slate"}
        />
      </div>

      {/* ── Weekly progress ── */}
      <div className="mx-4 mb-4 bg-card border border-border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold flex items-center gap-1.5 text-foreground/90">
            <Calendar size={14} className="text-muted-foreground" />Progreso semanal
          </h2>
          <div className="text-right">
            <p className="text-sm font-bold text-emerald-400">{formatCurrencyCompact(weekTotal)}</p>
            <p className="text-xs text-muted-foreground">{weekDaysWithSales}/7 días activos</p>
          </div>
        </div>
        <div className="flex items-end gap-1.5 h-14">
          {weekData.map((day) => {
            const pct = day.revenue > 0 ? Math.max(15, Math.round((day.revenue / weekMax) * 100)) : 0;
            return (
              <div key={day.dateStr} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full flex items-end" style={{ height: 40 }}>
                  <div
                    className={cn(
                      "w-full rounded-t-md transition-all duration-500",
                      day.isToday ? "bg-primary" : day.hasSales ? "bg-emerald-500/60" : "bg-secondary"
                    )}
                    style={{ height: day.hasSales ? `${pct}%` : "4px" }}
                  />
                </div>
                <span className={cn("text-[9px] font-medium", day.isToday ? "text-primary" : "text-muted-foreground/60")}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Metas activas ── */}
      {activeGoals.length > 0 && (
        <Section title="Metas activas" icon={<Target size={14} />} linkHref="/goals" linkLabel="Ver todas">
          <div className="space-y-3">
            {activeGoals.map((goal) => {
              const pct = computeGoalProgress(goal);
              const isLate = goal.status === "atrasada" || goal.status === "critica";
              return (
                <div key={goal.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm">{GOAL_CATEGORY_ICONS[goal.category]}</span>
                      <p className="text-xs font-medium truncate">{goal.title}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                      <span className={cn("text-xs font-bold", isLate ? "text-red-400" : pct >= 75 ? "text-emerald-400" : "text-primary")}>
                        {pct}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full progress-fill",
                        isLate ? "bg-red-500" : pct >= 75 ? "bg-emerald-500" : "bg-primary"
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <p className="text-xs text-muted-foreground/60">{goal.currentValue.toLocaleString()} / {goal.targetValue.toLocaleString()} {goal.unit}</p>
                    {goal.deadline && <p className="text-xs text-muted-foreground/60">vence {goal.deadline}</p>}
                  </div>
                </div>
              );
            })}
            {overdueGoals > 0 && (
              <div className="flex items-center gap-2 pt-1 border-t border-border/50">
                <AlertTriangle size={11} className="text-red-400" />
                <p className="text-xs text-red-400">{overdueGoals} meta{overdueGoals > 1 ? "s" : ""} atrasada{overdueGoals > 1 ? "s" : ""}</p>
              </div>
            )}
          </div>
        </Section>
      )}

      {/* ── Tasks summary ── */}
      {pendingTasks.length > 0 && (
        <div className="mx-4 mb-4 bg-card border border-border rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-muted-foreground" />
              <span className="text-sm font-semibold">{pendingTasks.length} tareas pendientes</span>
            </div>
            <a href="/tasks" className="text-xs text-primary">Ver agenda →</a>
          </div>
          {criticalTasks.length > 0 && (
            <div className="flex items-center gap-2 mt-2 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-xl">
              <Clock size={11} className="text-red-400" />
              <p className="text-xs text-red-400 font-medium">{criticalTasks.length} tarea{criticalTasks.length > 1 ? "s" : ""} urgente{criticalTasks.length > 1 ? "s" : ""} sin completar</p>
            </div>
          )}
        </div>
      )}

      {/* ── Sales chart ── */}
      <Section title="Ventas por día" icon={<BarChart2 size={14} />}>
        {!hasChartData ? (
          <div className="flex items-center justify-center h-32 text-muted-foreground/40 text-sm">Sin datos en este período</div>
        ) : (
          <div className="h-44 -mx-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradVentas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradUtilidad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false}
                  interval={period === "7d" ? 0 : Math.floor(chartDays / 7)} />
                <YAxis tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false}
                  tickFormatter={(v) => formatCurrencyCompact(v)} />
                <Tooltip
                  contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 10, fontSize: 11 }}
                  labelStyle={{ color: "#94a3b8" }}
                  formatter={(value: number, name: string) => [formatCurrency(value), name === "ventas" ? "Ventas" : "Utilidad"]}
                />
                <Area type="monotone" dataKey="ventas" stroke="#10b981" strokeWidth={2} fill="url(#gradVentas)" dot={false} />
                <Area type="monotone" dataKey="utilidad" stroke="#6366f1" strokeWidth={1.5} fill="url(#gradUtilidad)" dot={false} strokeDasharray="4 2" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="flex items-center gap-4 mt-2">
          <LegendDot color="bg-emerald-400" label="Ventas" />
          <LegendDot color="bg-indigo-400" label="Utilidad" dashed />
        </div>
      </Section>

      {/* ── Top products ── */}
      {topProducts.length > 0 && (
        <Section title="Top productos" icon={<TrendingUp size={14} />} linkHref="/sales" linkLabel="Ver ventas">
          <div className="space-y-3">
            {topProducts.map((p, i) => (
              <div key={p.name}>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-muted-foreground/60 w-4 flex-shrink-0">#{i + 1}</span>
                    <p className="text-sm font-medium truncate">{p.name}</p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-2">
                    <span className="text-xs text-muted-foreground">{p.units} u.</span>
                    <span className="text-sm font-semibold text-emerald-400">{formatCurrencyCompact(p.revenue)}</span>
                  </div>
                </div>
                <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full progress-fill"
                    style={{ width: `${Math.round((p.units / maxUnits) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* ── Critical stock ── */}
      {criticalProducts.length > 0 && (
        <Section title="Stock crítico" icon={<AlertTriangle size={14} />} linkHref="/products" linkLabel="Ver todo">
          <div className="space-y-2">
            {criticalProducts.map(({ product, days }) => {
              const alert = getStockAlert(days);
              const isOut = product.stock === 0;
              return (
                <div key={product.id} className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-xl border",
                  isOut || alert === "rojo" ? "bg-red-500/5 border-red-500/20" : "bg-amber-500/5 border-amber-500/20"
                )}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{product.name}</p>
                    <p className="text-xs text-muted-foreground">{isOut ? "Agotado" : `${product.stock} u. · mín ${product.minStock}`}</p>
                  </div>
                  <StockBadge alert={isOut ? "rojo" : alert} days={isOut ? 0 : days} className="ml-3 flex-shrink-0" />
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* ── Recent sales ── */}
      {recentSales.length > 0 && (
        <Section title="Actividad reciente" icon={<ShoppingCart size={14} />} linkHref="/sales" linkLabel="Ver todo">
          <div className="space-y-2">
            {recentSales.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{s.productName}</p>
                  <p className="text-xs text-muted-foreground">{s.quantity} u. · {formatDate(s.date)}</p>
                </div>
                <div className="text-right flex-shrink-0 ml-3">
                  <p className="text-sm font-semibold text-emerald-400">{formatCurrency(s.totalRevenue)}</p>
                  <p className="text-xs text-primary">+{formatCurrency(s.profit)}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Empty state */}
      {products.length === 0 && !loading && (
        <div className="mx-4 flex flex-col items-center justify-center py-12 text-center bg-card border border-border rounded-2xl">
          <Package size={40} className="text-muted-foreground/30 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">Sin datos aún</p>
          <p className="text-xs text-muted-foreground/60 mt-1 mb-4">Agregá productos y registrá ventas para ver métricas</p>
          <a href="/products" className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl">Agregar producto</a>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────

const KpiCard = memo(function KpiCard({ label, value, sub, icon, color }: {
  label: string; value: string; sub: string; icon: React.ReactNode;
  color: "emerald" | "primary" | "blue" | "red" | "amber" | "slate";
}) {
  const colors = {
    emerald: { icon: "text-emerald-400 bg-emerald-500/10", value: "text-emerald-400" },
    primary:  { icon: "text-primary bg-primary/10",        value: "text-primary" },
    blue:     { icon: "text-blue-400 bg-blue-500/10",      value: "text-foreground" },
    red:      { icon: "text-red-400 bg-red-500/10",        value: "text-red-400" },
    amber:    { icon: "text-amber-400 bg-amber-500/10",    value: "text-amber-400" },
    slate:    { icon: "text-slate-400 bg-slate-500/10",    value: "text-foreground" },
  }[color];
  return (
    <div className="bg-card border border-border rounded-2xl px-4 py-3.5">
      <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center mb-2.5", colors.icon)}>{icon}</div>
      <p className={cn("text-2xl font-bold", colors.value)}>{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
      <p className="text-xs text-muted-foreground/60 mt-0.5">{sub}</p>
    </div>
  );
});

const Section = memo(function Section({ title, icon, children, linkHref, linkLabel }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; linkHref?: string; linkLabel?: string;
}) {
  return (
    <div className="mx-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold flex items-center gap-1.5 text-foreground/90">
          <span className="text-muted-foreground">{icon}</span>{title}
        </h2>
        {linkHref && <a href={linkHref} className="text-xs text-muted-foreground hover:text-primary transition-colors">{linkLabel} →</a>}
      </div>
      <div className="bg-card border border-border rounded-2xl p-4">{children}</div>
    </div>
  );
});

const LegendDot = memo(function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={cn("w-3 h-0.5 rounded-full", color, dashed ? "border-dashed" : "")} />
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
});
