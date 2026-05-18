import { useState, useMemo } from "react";
import { useStore } from "@/lib/store";
import { cn, formatCurrency, formatCurrencyCompact } from "@/lib/utils";
import { getStockDaysRemaining, getStockAlert, computeGoalProgress, GOAL_CATEGORY_ICONS } from "@/lib/types";
import { computeMetrics, computeSystemScore, SCORE_COLORS } from "@/lib/analytics";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Cell, ReferenceLine,
} from "recharts";
import { format, subMonths, getDaysInMonth } from "date-fns";
import { es } from "date-fns/locale";
import {
  TrendingUp, TrendingDown, Package, Target, BarChart2,
  ArrowUpRight, ArrowDownRight, Minus, Zap, Clock,
  ShoppingCart, DollarSign, Layers, Star, AlertTriangle,
  ChevronRight,
} from "lucide-react";

type Period = "hoy" | "semana" | "mes" | "30d";

const PERIOD_LABELS: Record<Period, string> = {
  hoy: "Hoy", semana: "Esta semana", mes: "Este mes", "30d": "30 días",
};

export default function KPIs() {
  const { products, sales, goals, tasks, movements, loading } = useStore();
  const [period, setPeriod] = useState<Period>("mes");

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const monthStr = now.toISOString().slice(0, 7);
  const totalDaysInMonth = getDaysInMonth(now);
  const elapsedDaysInMonth = now.getDate();

  // ── Period sales ─────────────────────────────────────────────
  const filteredSales = useMemo(() => {
    const cutoff = new Date();
    if (period === "hoy")   return sales.filter((s) => s.date === todayStr);
    if (period === "semana") { cutoff.setDate(now.getDate() - 7); }
    else if (period === "mes") { cutoff.setDate(1); cutoff.setHours(0, 0, 0, 0); }
    else { cutoff.setDate(now.getDate() - 30); }
    return sales.filter((s) => new Date(s.date + "T12:00:00") >= cutoff);
  }, [sales, period, todayStr]);

  const totalRevenue = filteredSales.reduce((s, v) => s + v.totalRevenue, 0);
  const totalProfit  = filteredSales.reduce((s, v) => s + v.profit, 0);
  const totalUnits   = filteredSales.reduce((s, v) => s + v.quantity, 0);
  const avgMargin    = totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 100) : 0;

  // ── Compare prev period ───────────────────────────────────────
  const prevSales = useMemo(() => {
    if (period === "hoy") {
      const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
      return sales.filter((s) => s.date === yesterday.toISOString().split("T")[0]);
    }
    const days = period === "semana" ? 7 : period === "mes" ? elapsedDaysInMonth : 30;
    const from = new Date(now); from.setDate(now.getDate() - days * 2);
    const to   = new Date(now); to.setDate(now.getDate() - days);
    return sales.filter((s) => {
      const d = new Date(s.date + "T12:00:00");
      return d >= from && d < to;
    });
  }, [sales, period, elapsedDaysInMonth]);

  const prevRevenue = prevSales.reduce((s, v) => s + v.totalRevenue, 0);
  const revDelta    = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;

  // ── Month projection ─────────────────────────────────────────
  const monthSales = sales.filter((s) => s.date.startsWith(monthStr));
  const monthRevenue = monthSales.reduce((s, v) => s + v.totalRevenue, 0);
  const dailyRate    = elapsedDaysInMonth > 0 ? monthRevenue / elapsedDaysInMonth : 0;
  const projection   = Math.round(dailyRate * totalDaysInMonth);
  const daysLeft     = totalDaysInMonth - elapsedDaysInMonth;
  const projectedLeft = Math.round(dailyRate * daysLeft);

  // Best active goal for this month (ventas)
  const salesGoal = useMemo(() => {
    return goals
      .filter((g) => g.category === "ventas" && g.status !== "completada")
      .sort((a, b) => b.targetValue - a.targetValue)[0];
  }, [goals]);

  const goalTarget  = salesGoal?.targetValue ?? 0;
  const goalProgress = goalTarget > 0 ? Math.min(100, Math.round((monthRevenue / goalTarget) * 100)) : 0;

  // ── System score ─────────────────────────────────────────────
  const score = useMemo(() =>
    computeSystemScore(products, sales, goals, tasks, movements),
  [products, sales, goals, tasks, movements]);
  const scoreColors = SCORE_COLORS[score.level];

  // ── 6-month chart ─────────────────────────────────────────────
  const chart6m = useMemo(() => {
    return Array.from({ length: 6 }).map((_, i) => {
      const d = subMonths(now, 5 - i);
      const m = format(d, "yyyy-MM");
      const rev = sales.filter((s) => s.date.startsWith(m)).reduce((s, v) => s + v.totalRevenue, 0);
      const prof = sales.filter((s) => s.date.startsWith(m)).reduce((s, v) => s + v.profit, 0);
      const goal = goals
        .filter((g) => g.category === "ventas")
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]?.targetValue;
      return {
        label: format(d, "MMM", { locale: es }),
        ventas: rev, utilidad: prof, meta: goal ?? 0,
        current: m === monthStr,
      };
    });
  }, [sales, goals, monthStr]);

  // ── Product rotation ─────────────────────────────────────────
  const rotation = useMemo(() => {
    const d30 = new Date(now); d30.setDate(now.getDate() - 30);
    const d14 = new Date(now); d14.setDate(now.getDate() - 14);
    const salesMap: Record<string, { name: string; qty: number; rev: number; profit: number }> = {};
    sales.filter((s) => new Date(s.date + "T12:00:00") >= d30).forEach((s) => {
      if (!salesMap[s.productId]) salesMap[s.productId] = { name: s.productName, qty: 0, rev: 0, profit: 0 };
      salesMap[s.productId].qty += s.quantity;
      salesMap[s.productId].rev += s.totalRevenue;
      salesMap[s.productId].profit += s.profit;
    });
    const soldIds14 = new Set(sales.filter((s) => new Date(s.date + "T12:00:00") >= d14).map((s) => s.productId));
    const fast = Object.entries(salesMap).sort(([, a], [, b]) => b.qty - a.qty).slice(0, 5);
    const slow = products
      .filter((p) => p.stock > 0 && !soldIds14.has(p.id))
      .sort((a, b) => b.stock - a.stock)
      .slice(0, 5);
    return { fast, slow };
  }, [products, sales]);

  // ── Stock days remaining ──────────────────────────────────────
  const stockDays = useMemo(() =>
    products
      .filter((p) => p.stock > 0)
      .map((p) => ({ product: p, days: getStockDaysRemaining(p, movements) }))
      .sort((a, b) => (a.days ?? 999) - (b.days ?? 999))
      .slice(0, 8),
  [products, movements]);

  // ── Today tasks ───────────────────────────────────────────────
  const todayTasks = tasks
    .filter((t) => t.date === todayStr && t.status !== "completada" && t.status !== "cancelada")
    .sort((a, b) => {
      const order = { critica: 0, urgente: 1, alta: 2, media: 3, baja: 4 };
      return (order[a.priority as keyof typeof order] ?? 3) - (order[b.priority as keyof typeof order] ?? 3);
    })
    .slice(0, 5);

  // ── Goals by category ─────────────────────────────────────────
  const activeGoals = useMemo(() =>
    goals
      .filter((g) => g.status !== "completada")
      .map((g) => ({ ...g, pct: computeGoalProgress(g) }))
      .sort((a, b) => {
        const order = { critica: 0, atrasada: 0, en_progreso: 1, pendiente: 2 };
        return (order[a.status as keyof typeof order] ?? 2) - (order[b.status as keyof typeof order] ?? 2);
      })
      .slice(0, 6),
  [goals]);

  const maxFastQty = rotation.fast[0]?.[1]?.qty ?? 1;

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">KPIs & Métricas</h1>
            <p className="text-xs text-muted-foreground mt-0.5">Panel de control operativo</p>
          </div>
          {/* System score badge */}
          <div className={cn("px-3 py-1.5 rounded-xl border text-center", scoreColors.bg)}>
            <p className={cn("text-2xl font-bold leading-none", scoreColors.ring)}>{score.total}</p>
            <p className={cn("text-[9px] font-semibold mt-0.5 uppercase tracking-wide", scoreColors.label)}>
              {score.level}
            </p>
          </div>
        </div>
      </div>

      {/* Period filter */}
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

      {/* KPI grid */}
      <div className="px-4 grid grid-cols-2 gap-2.5 mb-4">
        <KpiTile
          label="Ventas"
          value={formatCurrencyCompact(totalRevenue)}
          sub={`${filteredSales.length} transacciones`}
          icon={<DollarSign size={14} className="text-emerald-400" />}
          delta={period !== "hoy" ? revDelta : undefined}
          color="emerald"
        />
        <KpiTile
          label="Utilidad"
          value={formatCurrencyCompact(totalProfit)}
          sub={`${avgMargin}% margen`}
          icon={<TrendingUp size={14} className="text-primary" />}
          color="primary"
        />
        <KpiTile
          label="Unidades"
          value={String(totalUnits)}
          sub="vendidas"
          icon={<ShoppingCart size={14} className="text-blue-400" />}
          color="blue"
        />
        <KpiTile
          label="Promedio por venta"
          value={filteredSales.length > 0 ? formatCurrencyCompact(totalRevenue / filteredSales.length) : "$0"}
          sub="ticket promedio"
          icon={<Layers size={14} className="text-purple-400" />}
          color="purple"
        />
      </div>

      {/* Month projection */}
      <div className="mx-4 mb-4 bg-card border border-border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <Zap size={11} className="text-primary" />Proyección de mes
          </h2>
          <span className="text-xs text-muted-foreground">Día {elapsedDaysInMonth}/{totalDaysInMonth}</span>
        </div>
        <div className="flex items-end justify-between gap-4 mb-3">
          <div>
            <p className="text-xs text-muted-foreground">Acumulado</p>
            <p className="text-2xl font-bold text-emerald-400">{formatCurrencyCompact(monthRevenue)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Proyectado</p>
            <p className="text-2xl font-bold text-foreground">{formatCurrencyCompact(projection)}</p>
          </div>
        </div>
        {/* Progress bar */}
        {goalTarget > 0 && (
          <>
            <div className="h-2.5 bg-secondary rounded-full overflow-hidden relative mb-1.5">
              <div
                className={cn("h-full rounded-full transition-all duration-700",
                  goalProgress >= 100 ? "bg-emerald-400" : goalProgress >= 70 ? "bg-primary" : goalProgress >= 40 ? "bg-amber-400" : "bg-red-400"
                )}
                style={{ width: `${Math.min(goalProgress, 100)}%` }}
              />
              {/* projection marker */}
              {projection > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white/50 rounded-full"
                  style={{ left: `${Math.min((projection / goalTarget) * 100, 100)}%` }}
                />
              )}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{goalProgress}% de meta {formatCurrencyCompact(goalTarget)}</span>
              <span className={cn("font-medium",
                projection >= goalTarget ? "text-emerald-400" : "text-amber-400"
              )}>
                {projection >= goalTarget ? "✓ En camino" : `Faltan ${formatCurrencyCompact(goalTarget - projection)} proyectados`}
              </span>
            </div>
          </>
        )}
        <div className="mt-3 pt-3 border-t border-border/50 grid grid-cols-2 gap-3">
          <div className="bg-secondary rounded-xl px-3 py-2">
            <p className="text-[10px] text-muted-foreground">Ritmo diario</p>
            <p className="text-sm font-bold text-foreground">{formatCurrencyCompact(dailyRate)}/día</p>
          </div>
          <div className="bg-secondary rounded-xl px-3 py-2">
            <p className="text-[10px] text-muted-foreground">Proyectado restante</p>
            <p className="text-sm font-bold text-primary">+{formatCurrencyCompact(projectedLeft)}</p>
          </div>
        </div>
      </div>

      {/* 6-month chart */}
      <div className="mx-4 mb-4 bg-card border border-border rounded-2xl p-4">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-1.5">
          <BarChart2 size={11} />Últimos 6 meses
        </h2>
        <div className="h-40 -mx-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart6m} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff06" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip
                contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 10, fontSize: 11 }}
                formatter={(v: number, name: string) => [formatCurrencyCompact(v), name === "ventas" ? "Ventas" : "Utilidad"]}
              />
              <Bar dataKey="ventas" radius={[4, 4, 0, 0]} maxBarSize={28}>
                {chart6m.map((d, i) => (
                  <Cell key={i} fill={d.current ? "hsl(var(--primary))" : "#10b981"} opacity={d.current ? 1 : 0.5} />
                ))}
              </Bar>
              <Bar dataKey="utilidad" radius={[4, 4, 0, 0]} maxBarSize={28} fill="#6366f1" opacity={0.4} />
              {chart6m.some((d) => d.meta > 0) && (
                <ReferenceLine y={chart6m.find((d) => d.current)?.meta} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1.5} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="flex items-center gap-4 mt-1">
          <LegendDot color="bg-emerald-400" label="Ventas" />
          <LegendDot color="bg-indigo-400" label="Utilidad" />
          <LegendDot color="bg-amber-400" label="Meta" dashed />
        </div>
      </div>

      {/* Metas progress */}
      {activeGoals.length > 0 && (
        <Section title="Metas activas" icon={<Target size={11} />} link="/goals">
          <div className="space-y-3">
            {activeGoals.map((g) => {
              const isLate = g.status === "atrasada" || g.status === "critica";
              const barColor = isLate ? "bg-red-500" : g.pct >= 75 ? "bg-emerald-500" : "bg-primary";
              return (
                <div key={g.id}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm flex-shrink-0">{GOAL_CATEGORY_ICONS[g.category]}</span>
                      <p className="text-xs font-medium truncate">{g.title}</p>
                    </div>
                    <span className={cn("text-xs font-bold flex-shrink-0 ml-2",
                      isLate ? "text-red-400" : g.pct >= 75 ? "text-emerald-400" : "text-primary"
                    )}>{g.pct}%</span>
                  </div>
                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div className={cn("h-full rounded-full transition-all duration-500", barColor)} style={{ width: `${g.pct}%` }} />
                  </div>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                    {g.currentValue.toLocaleString("es-AR")} / {g.targetValue.toLocaleString("es-AR")} {g.unit}
                    {g.deadline ? ` · vence ${g.deadline}` : ""}
                  </p>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* Product rotation */}
      <Section title="Rotación de productos" icon={<TrendingUp size={11} />}>
        {/* Fast movers */}
        {rotation.fast.length > 0 && (
          <>
            <p className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wide mb-2 flex items-center gap-1">
              <Star size={9} />Mejor rotación (30 días)
            </p>
            <div className="space-y-2 mb-4">
              {rotation.fast.map(([id, p], i) => (
                <div key={id}>
                  <div className="flex items-center justify-between mb-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-bold text-muted-foreground/50 w-3">#{i + 1}</span>
                      <p className="text-xs font-medium truncate">{p.name}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                      <span className="text-xs text-muted-foreground">{p.qty} u.</span>
                      <span className="text-xs font-semibold text-emerald-400">{formatCurrencyCompact(p.rev)}</span>
                    </div>
                  </div>
                  <div className="h-1 bg-secondary rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500/60 rounded-full" style={{ width: `${Math.round((p.qty / maxFastQty) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Slow movers */}
        {rotation.slow.length > 0 && (
          <>
            <p className="text-[10px] font-semibold text-amber-400 uppercase tracking-wide mb-2 flex items-center gap-1">
              <Clock size={9} />Sin movimiento (14+ días)
            </p>
            <div className="space-y-1.5">
              {rotation.slow.map((p) => (
                <div key={p.id} className="flex items-center justify-between bg-amber-500/5 border border-amber-500/15 rounded-xl px-3 py-2">
                  <p className="text-xs font-medium truncate flex-1">{p.name}</p>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                    <span className="text-xs text-muted-foreground">{p.stock} u.</span>
                    <span className="text-xs text-amber-400 font-medium">Sin vender</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {rotation.fast.length === 0 && rotation.slow.length === 0 && (
          <p className="text-xs text-muted-foreground/60 text-center py-4">Sin datos de ventas para analizar rotación</p>
        )}
      </Section>

      {/* Stock days remaining */}
      {stockDays.length > 0 && (
        <Section title="Días de stock restantes" icon={<Package size={11} />} link="/products">
          <div className="space-y-2">
            {stockDays.map(({ product, days }) => {
              const alert = getStockAlert(days);
              const pct = days !== null ? Math.min(100, Math.round((days / 30) * 100)) : 100;
              const barColor =
                product.stock === 0 ? "bg-red-500" :
                alert === "rojo" ? "bg-red-500" :
                alert === "amarillo" ? "bg-amber-400" : "bg-emerald-500";
              return (
                <div key={product.id}>
                  <div className="flex items-center justify-between mb-0.5">
                    <p className="text-xs font-medium truncate flex-1">{product.name}</p>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                      <span className="text-xs text-muted-foreground">{product.stock} u.</span>
                      <span className={cn("text-xs font-semibold",
                        alert === "rojo" ? "text-red-400" :
                        alert === "amarillo" ? "text-amber-400" : "text-muted-foreground"
                      )}>
                        {days !== null ? `~${days}d` : "∞"}
                      </span>
                    </div>
                  </div>
                  <div className="h-1 bg-secondary rounded-full overflow-hidden">
                    <div className={cn("h-full rounded-full transition-all", barColor)} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* Today's tasks */}
      {todayTasks.length > 0 && (
        <Section title="Tareas de hoy" icon={<Clock size={11} />} link="/tasks">
          <div className="space-y-2">
            {todayTasks.map((t) => {
              const prioColors: Record<string, string> = {
                critica: "text-red-400 bg-red-500/10 border-red-500/20",
                urgente: "text-amber-400 bg-amber-500/10 border-amber-500/20",
                alta: "text-blue-400 bg-blue-500/10 border-blue-500/20",
                media: "text-slate-400 bg-slate-500/10 border-slate-500/20",
                baja: "text-slate-400 bg-slate-500/10 border-slate-500/20",
              };
              return (
                <div key={t.id} className={cn("flex items-center gap-2 px-3 py-2 rounded-xl border", prioColors[t.priority] ?? "border-border bg-secondary")}>
                  <span className="text-sm flex-shrink-0">{
                    t.priority === "critica" ? "🔴" : t.priority === "urgente" ? "🟡" : "🔵"
                  }</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{t.title}</p>
                    <p className="text-[10px] text-muted-foreground">{t.category}</p>
                  </div>
                  <span className="text-[10px] font-semibold flex-shrink-0 capitalize">{t.priority}</span>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* System score breakdown */}
      <Section title="Score del sistema" icon={<Zap size={11} />} link="/centro">
        <div className="space-y-3">
          {score.breakdown.map((b) => {
            const pct = Math.round((b.score / b.max) * 100);
            const barColor = pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-primary" : pct >= 25 ? "bg-amber-500" : "bg-red-500";
            return (
              <div key={b.label}>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-medium">{b.label}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">{b.note}</span>
                    <span className="text-xs font-bold">{b.score}/{b.max}</span>
                  </div>
                </div>
                <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                  <div className={cn("h-full rounded-full transition-all duration-500", barColor)} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          <div className={cn("flex items-center justify-between px-3 py-2.5 rounded-xl border mt-1", scoreColors.bg)}>
            <p className="text-sm font-semibold">Score total</p>
            <p className={cn("text-xl font-bold", scoreColors.ring)}>{score.total}/100 · {score.level}</p>
          </div>
        </div>
      </Section>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────

function KpiTile({ label, value, sub, icon, delta, color }: {
  label: string; value: string; sub: string; icon: React.ReactNode;
  delta?: number; color: "emerald" | "primary" | "blue" | "purple" | "amber";
}) {
  const colors = {
    emerald: "text-emerald-400 bg-emerald-500/10",
    primary:  "text-primary bg-primary/10",
    blue:     "text-blue-400 bg-blue-500/10",
    purple:   "text-purple-400 bg-purple-500/10",
    amber:    "text-amber-400 bg-amber-500/10",
  }[color];
  return (
    <div className="bg-card border border-border rounded-2xl px-4 py-3.5">
      <div className="flex items-center justify-between mb-2">
        <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center", colors)}>{icon}</div>
        {delta !== undefined && Math.abs(delta) > 1 && (
          <div className={cn("flex items-center gap-0.5 text-[10px] font-semibold",
            delta >= 0 ? "text-emerald-400" : "text-red-400"
          )}>
            {delta >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
            {Math.abs(Math.round(delta))}%
          </div>
        )}
      </div>
      <p className="text-xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
      <p className="text-[10px] text-muted-foreground/60">{sub}</p>
    </div>
  );
}

function Section({ title, icon, children, link }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; link?: string;
}) {
  return (
    <div className="mx-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <span>{icon}</span>{title}
        </h2>
        {link && (
          <a href={link} className="text-xs text-primary flex items-center gap-0.5">
            Ver <ChevronRight size={11} />
          </a>
        )}
      </div>
      <div className="bg-card border border-border rounded-2xl p-4">{children}</div>
    </div>
  );
}

function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={cn("w-3 h-0.5 rounded-full", color, dashed && "opacity-60")} />
      <span className="text-[10px] text-muted-foreground">{label}</span>
    </div>
  );
}
