import { useMemo, useState } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { buildContext } from "@/lib/ai/contextManager";
import { generateInsights, getSystemHealthLabel } from "@/lib/ai/analyticsEngine";
import { generateAlerts, getDismissedIds } from "@/lib/automations";
import { getMonthlyPnL, getProductMargins, getMonthGrowth, getQuarterlyProjection, fmt } from "@/lib/financiero";
import { getExpenses } from "@/lib/expenseStore";
import { getClients, getClientStats } from "@/lib/clientStore";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, Area, AreaChart,
} from "recharts";
import {
  Sparkles, TrendingUp, TrendingDown, Target, AlertTriangle,
  Users, Package, DollarSign, ChevronRight, Brain, Zap,
  ArrowUpRight, ArrowDownRight, BarChart2, Star,
} from "lucide-react";

export default function CEO() {
  usePageTracking("ceo", "Panel CEO");
  const { products, sales, goals, tasks, movements } = useStore();

  const ctx = useMemo(() => buildContext(products, sales, goals, tasks, movements), [products, sales, goals, tasks, movements]);
  const health = getSystemHealthLabel(ctx.systemScore);

  const expenses = useMemo(() => getExpenses(), []);
  const clients = useMemo(() => getClients(), []);
  const clientStats = useMemo(() => getClientStats(clients), [clients]);

  const pnl6 = useMemo(() => getMonthlyPnL(sales, expenses, 6), [sales, expenses]);
  const currentPnL = pnl6[pnl6.length - 1];
  const growth = useMemo(() => getMonthGrowth(pnl6), [pnl6]);
  const projection = useMemo(() => getQuarterlyProjection(pnl6), [pnl6]);
  const margins = useMemo(() => getProductMargins(products, sales), [products, sales]);

  const dismissed = getDismissedIds();
  const allAlerts = generateAlerts(products, sales, goals, movements);
  const critAlerts = allAlerts.filter((a) => !dismissed.has(a.id) && (a.priority === "critica" || a.priority === "urgente"));

  const completedGoals = goals.filter((g) => g.status === "completada").length;
  const goalRate = goals.length > 0 ? Math.round((completedGoals / goals.length) * 100) : 0;

  const chartData = pnl6.map((m) => ({
    name: m.monthLabel.split(" ")[0],
    Ingresos: Math.round(m.revenue),
    Ganancia: Math.round(m.netProfit),
  }));

  const todayStr = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-muted-foreground capitalize">{todayStr}</p>
            <h1 className="text-xl font-bold tracking-tight mt-0.5">Panel Ejecutivo</h1>
            <p className="text-xs text-muted-foreground">Vista CEO · Makako Suplementos</p>
          </div>
          <div className={cn(
            "flex items-center gap-2 px-3 py-2 rounded-2xl border",
            ctx.systemScore >= 80 ? "bg-emerald-500/10 border-emerald-500/20" :
            ctx.systemScore >= 60 ? "bg-amber-500/10 border-amber-500/20" :
            "bg-red-500/10 border-red-500/20"
          )}>
            <Sparkles size={13} className={ctx.systemScore >= 80 ? "text-emerald-400" : ctx.systemScore >= 60 ? "text-amber-400" : "text-red-400"} />
            <div className="text-right">
              <p className={cn("text-lg font-black leading-none",
                ctx.systemScore >= 80 ? "text-emerald-400" : ctx.systemScore >= 60 ? "text-amber-400" : "text-red-400"
              )}>{ctx.systemScore}</p>
              <p className="text-[8px] text-muted-foreground">/ 100</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── KPIs financieros ────────────────────────────────── */}
      <Section label="Finanzas del mes" icon={<DollarSign size={12} />} href="/financiero">
        <div className="grid grid-cols-2 gap-2">
          <KPICard
            label="Ingresos"
            value={fmt(currentPnL?.revenue ?? 0)}
            trend={growth.revenue}
            trendLabel={`${growth.revenue >= 0 ? "+" : ""}${growth.revenue.toFixed(0)}% MoM`}
            color="text-emerald-400"
          />
          <KPICard
            label="Utilidad neta"
            value={fmt(currentPnL?.netProfit ?? 0)}
            trend={currentPnL?.netProfit ?? 0}
            trendLabel={`Margen ${currentPnL?.netMargin?.toFixed(1) ?? 0}%`}
            color={(currentPnL?.netProfit ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}
          />
          <KPICard
            label="Margen bruto"
            value={`${currentPnL?.grossMargin?.toFixed(1) ?? 0}%`}
            color="text-blue-400"
          />
          <KPICard
            label="Proy. trimestral"
            value={fmt(projection)}
            color="text-primary"
            trendLabel="↗ 3 meses"
          />
        </div>
      </Section>

      {/* ── Revenue chart ────────────────────────────────────── */}
      <Section label="Evolución 6 meses" icon={<BarChart2 size={12} />}>
        <div className="bg-card border border-border rounded-2xl p-4">
          {pnl6.every((m) => m.revenue === 0) ? (
            <div className="flex items-center justify-center py-10 text-center">
              <div>
                <BarChart2 size={28} className="text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">Sin datos de ventas aún</p>
              </div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={150}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #2d2d2d", borderRadius: 10, fontSize: 11 }}
                  formatter={(v: number) => fmt(v)} />
                <Area type="monotone" dataKey="Ingresos" stroke="#10b981" fill="url(#colorRevenue)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Ganancia" stroke="#3b82f6" strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
              </AreaChart>
            </ResponsiveContainer>
          )}
          <div className="flex items-center gap-4 justify-center mt-2">
            <div className="flex items-center gap-1.5"><div className="w-3 h-0.5 bg-emerald-500" /><span className="text-[10px] text-muted-foreground">Ingresos</span></div>
            <div className="flex items-center gap-1.5"><div className="w-3 h-0.5 bg-blue-500 border-dashed" /><span className="text-[10px] text-muted-foreground">Ganancia</span></div>
          </div>
        </div>
      </Section>

      {/* ── Top productos ────────────────────────────────────── */}
      <Section label="Productos estrella" icon={<Star size={12} />} href="/products">
        {margins.length === 0 ? (
          <EmptyCard icon="📦" text="Sin ventas registradas aún" />
        ) : (
          <div className="space-y-2">
            {margins.slice(0, 4).map((m, i) => (
              <div key={m.productId} className="flex items-center gap-3 bg-card border border-border rounded-xl px-3 py-2.5">
                <span className="text-sm font-black text-muted-foreground/40 w-4 text-center">#{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold truncate">{m.productName}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 h-1 bg-secondary rounded-full overflow-hidden">
                      <div className="h-full bg-primary/60 rounded-full" style={{ width: `${m.share}%` }} />
                    </div>
                    <span className="text-[9px] text-muted-foreground flex-shrink-0">{m.share.toFixed(0)}%</span>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-bold text-emerald-400">{fmt(m.revenue)}</p>
                  <p className="text-[9px] text-muted-foreground">{m.margin.toFixed(1)}% margen</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ── Metas ────────────────────────────────────────────── */}
      <Section label="Estado de metas" icon={<Target size={12} />} href="/goals">
        <div className="bg-card border border-border rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-muted-foreground">{completedGoals} de {goals.length} completadas</p>
            <span className={cn("text-lg font-black", goalRate >= 70 ? "text-emerald-400" : goalRate >= 40 ? "text-amber-400" : "text-red-400")}>
              {goalRate}%
            </span>
          </div>
          <div className="h-2 bg-secondary rounded-full overflow-hidden">
            <div className={cn("h-full rounded-full transition-all", goalRate >= 70 ? "bg-emerald-400" : goalRate >= 40 ? "bg-amber-400" : "bg-red-400")}
              style={{ width: `${goalRate}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {[
              { label: "Completadas", count: goals.filter((g) => g.status === "completada").length, color: "text-emerald-400" },
              { label: "En progreso", count: goals.filter((g) => g.status === "en_progreso").length, color: "text-blue-400" },
              { label: "Críticas", count: goals.filter((g) => g.status === "critica" || g.status === "atrasada").length, color: "text-red-400" },
            ].map((s) => (
              <div key={s.label} className="text-center">
                <p className={cn("text-xl font-bold", s.color)}>{s.count}</p>
                <p className="text-[9px] text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* ── Operaciones ─────────────────────────────────────── */}
      <Section label="Operaciones" icon={<Zap size={12} />}>
        <div className="grid grid-cols-2 gap-2">
          <OperatingCard
            label="Clientes registrados"
            value={String(clientStats.total)}
            sub={`${clientStats.vip} VIP`}
            icon="👥"
            href="/clientes"
          />
          <OperatingCard
            label="Stock crítico"
            value={String(ctx.criticalStock.length + ctx.outOfStock.length)}
            sub={`${ctx.outOfStock.length} sin stock`}
            icon="📦"
            href="/products"
          />
          <OperatingCard
            label="Tareas hoy"
            value={String(ctx.todayTasks)}
            sub={ctx.overdueTasks > 0 ? `${ctx.overdueTasks} vencidas` : "Al día"}
            icon="✅"
            href="/tasks"
          />
          <OperatingCard
            label="Alertas activas"
            value={String(critAlerts.length)}
            sub={critAlerts.length > 0 ? "Requieren atención" : "Todo OK"}
            icon={critAlerts.length > 0 ? "🔴" : "🟢"}
            href="/centro"
          />
        </div>
      </Section>

      {/* ── Alertas críticas ─────────────────────────────────── */}
      {critAlerts.length > 0 && (
        <Section label="Alertas críticas" icon={<AlertTriangle size={12} />} href="/centro">
          <div className="space-y-2">
            {critAlerts.slice(0, 3).map((alert) => (
              <a key={alert.id} href="/centro" className="flex items-center gap-3 bg-card border border-amber-500/20 rounded-xl px-3 py-2.5 hover:border-amber-500/30 transition-all">
                <AlertTriangle size={13} className="text-amber-400 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold truncate">{alert.title}</p>
                  <p className="text-[10px] text-muted-foreground line-clamp-1">{alert.description}</p>
                </div>
                <ChevronRight size={12} className="text-muted-foreground flex-shrink-0" />
              </a>
            ))}
          </div>
        </Section>
      )}

      {/* ── Quick links ──────────────────────────────────────── */}
      <Section label="Módulos">
        <div className="grid grid-cols-3 gap-2">
          {[
            { href: "/financiero", icon: "💰", label: "Financiero" },
            { href: "/clientes",   icon: "👥", label: "Clientes" },
            { href: "/kpis",       icon: "📊", label: "KPIs" },
            { href: "/asistente",  icon: "🧠", label: "IA" },
            { href: "/playbook",   icon: "📖", label: "Playbook" },
            { href: "/integrations",icon: "🔗", label: "Integrac." },
          ].map((item) => (
            <a key={item.href} href={item.href} className="flex flex-col items-center gap-2 bg-card border border-border rounded-xl px-2 py-4 hover:border-primary/20 active:scale-95 transition-all">
              <span className="text-2xl">{item.icon}</span>
              <span className="text-[10px] text-muted-foreground font-medium">{item.label}</span>
            </a>
          ))}
        </div>
      </Section>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────

function Section({ label, icon, href, children }: {
  label: string; icon?: React.ReactNode; href?: string; children: React.ReactNode;
}) {
  return (
    <div className="px-4 mb-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          {icon}{label}
        </h2>
        {href && <a href={href} className="text-xs text-primary">Ver →</a>}
      </div>
      {children}
    </div>
  );
}

function KPICard({ label, value, trend, trendLabel, color }: {
  label: string; value: string; trend?: number; trendLabel?: string; color?: string;
}) {
  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-bold mt-1", color ?? "text-foreground")}>{value}</p>
      {trendLabel && (
        <p className={cn("text-[10px] mt-0.5 flex items-center gap-0.5",
          trend !== undefined ? (trend >= 0 ? "text-emerald-400" : "text-red-400") : "text-muted-foreground")}>
          {trend !== undefined && (trend >= 0 ? <ArrowUpRight size={9} /> : <ArrowDownRight size={9} />)}
          {trendLabel}
        </p>
      )}
    </div>
  );
}

function OperatingCard({ label, value, sub, icon, href }: {
  label: string; value: string; sub?: string; icon: string; href: string;
}) {
  return (
    <a href={href} className="flex items-center gap-3 bg-card border border-border rounded-xl px-3 py-3 hover:border-primary/20 active:scale-[0.97] transition-all">
      <span className="text-2xl flex-shrink-0">{icon}</span>
      <div>
        <p className="text-base font-bold leading-tight">{value}</p>
        <p className="text-[9px] text-muted-foreground leading-tight mt-0.5">{label}</p>
        {sub && <p className="text-[9px] text-muted-foreground/60">{sub}</p>}
      </div>
    </a>
  );
}

function EmptyCard({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 bg-card border border-border rounded-2xl">
      <span className="text-3xl mb-2">{icon}</span>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  );
}
