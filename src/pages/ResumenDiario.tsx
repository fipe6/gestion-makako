import { useMemo, memo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import PWAInstallBanner from "@/components/PWAInstallBanner";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { buildContext } from "@/lib/ai/contextManager";
import { generateInsights, getSalesTrendLabel } from "@/lib/ai/analyticsEngine";
import { generateRecommendations } from "@/lib/ai/recommendationEngine";
import { generateAlerts, getDismissedIds } from "@/lib/automations";
import { TrendingUp, TrendingDown, ChevronRight, Clock } from "lucide-react";

const GREETING = (() => {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
})();

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

export default function ResumenDiario() {
  usePageTracking("inicio", "Inicio");
  const { products, sales, goals, tasks, movements } = useStore();
  const bizName = localStorage.getItem("makako-business-name") ?? "";

  const ctx = useMemo(
    () => buildContext(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );

  const insights = useMemo(() => generateInsights(ctx), [ctx]);
  const recs     = useMemo(() => generateRecommendations(ctx), [ctx]);
  const trend    = getSalesTrendLabel(ctx.salesGrowthWeekly);

  const dismissed  = getDismissedIds();
  const critAlerts = generateAlerts(products, sales, goals, movements)
    .filter((a) => !dismissed.has(a.id) && (a.priority === "critica" || a.priority === "urgente"))
    .slice(0, 2);

  const todayPending = tasks.filter(
    (t) => t.date === ctx.today && t.status !== "completada" && t.status !== "cancelada"
  );
  const topFocus = recs[0];

  const firstName = bizName ? bizName.split(" ")[0] : "";

  return (
    <div className="page-transition pb-28">
      <PWAInstallBanner />

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="px-5 pt-8 pb-6">
        <p className="text-[11px] text-muted-foreground/60 font-medium mb-1">{ctx.todayLabel}</p>
        <h1 className="text-[28px] font-bold tracking-tight leading-none">
          {GREETING}{firstName ? `, ${firstName}` : ""}
        </h1>
      </div>

      {/* ── Hero KPIs ───────────────────────────────────────────── */}
      <div className="px-5 mb-7">
        <div className="grid grid-cols-2 gap-3">
          <HeroKPI
            label="Hoy"
            value={fmt(ctx.todaySalesRevenue)}
            sub={ctx.todaySalesCount > 0
              ? `${ctx.todaySalesCount} venta${ctx.todaySalesCount > 1 ? "s" : ""}`
              : "Sin ventas"}
            trend={ctx.todaySalesRevenue > 0
              ? ctx.todaySalesRevenue >= ctx.avgDailyRevenue ? "up" : "down"
              : undefined}
          />
          <HeroKPI
            label="Este mes"
            value={fmt(ctx.monthRevenue)}
            sub={ctx.projectedMonthRevenue > 0 ? `→ ${fmt(ctx.projectedMonthRevenue)}` : "sin proyección"}
            highlight
          />
        </div>

        {/* Tendencia semanal — compacta */}
        {ctx.weekRevenue > 0 && (
          <div className="mt-2.5 flex items-center gap-2 px-0.5">
            <div className={cn("w-1 h-1 rounded-full flex-shrink-0",
              ctx.salesGrowthWeekly >= 0 ? "bg-emerald-400" : "bg-red-400"
            )} />
            <p className="text-[11px] text-muted-foreground">
              Semana: <span className={cn("font-semibold", trend.color)}>{trend.label}</span>
              <span className="text-muted-foreground/60"> · {fmt(ctx.weekRevenue)}</span>
            </p>
          </div>
        )}
      </div>

      {/* ── Enfoque del día ─────────────────────────────────────── */}
      {topFocus && (
        <div className="px-5 mb-7">
          <p className="text-[10px] text-primary font-semibold uppercase tracking-widest mb-2">
            Enfoque
          </p>
          <div className="rounded-2xl bg-primary/8 border border-primary/15 p-4">
            <p className="text-sm font-semibold leading-snug mb-1.5">{topFocus.title}</p>
            <p className="text-[12px] text-muted-foreground leading-relaxed line-clamp-2">
              {topFocus.body}
            </p>
            <a
              href={topFocus.actionHref}
              className="mt-3 inline-flex items-center gap-1 text-[12px] text-primary font-semibold"
            >
              {topFocus.actionLabel} <ChevronRight size={11} />
            </a>
          </div>
        </div>
      )}

      {/* ── Alertas críticas ────────────────────────────────────── */}
      {critAlerts.length > 0 && (
        <div className="px-5 mb-7">
          <Row label="Alertas" href="/centro" />
          <div className="space-y-1.5">
            {critAlerts.map((alert) => (
              <a
                key={alert.id}
                href="/centro"
                className="flex items-center gap-3 bg-card border border-amber-500/20 rounded-xl px-4 py-3 active:opacity-70 transition-opacity"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-medium truncate">{alert.title}</p>
                </div>
                <ChevronRight size={11} className="text-muted-foreground flex-shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* ── Agenda de hoy ───────────────────────────────────────── */}
      <div className="px-5 mb-7">
        <Row label="Agenda" href="/tasks" />
        {todayPending.length === 0 ? (
          <p className="text-[12px] text-muted-foreground py-1">
            Sin pendientes hoy
            {ctx.overdueTasks > 0 && ` · ${ctx.overdueTasks} vencidas`}
          </p>
        ) : (
          <div className="space-y-1.5">
            {todayPending.slice(0, 3).map((t) => (
              <a
                key={t.id}
                href="/tasks"
                className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3 active:opacity-70 transition-opacity"
              >
                <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0",
                  t.priority === "critica"    ? "bg-red-400" :
                  t.priority === "urgente"    ? "bg-amber-400" :
                  t.priority === "importante" ? "bg-blue-400" : "bg-border"
                )} />
                <p className="text-[12px] flex-1 truncate">{t.title}</p>
                {t.time && (
                  <p className="text-[10px] text-muted-foreground flex-shrink-0 flex items-center gap-0.5">
                    <Clock size={9} />{t.time}
                  </p>
                )}
              </a>
            ))}
            {todayPending.length > 3 && (
              <a href="/tasks" className="block text-center text-[12px] text-primary py-1">
                +{todayPending.length - 3} más
              </a>
            )}
          </div>
        )}
      </div>

      {/* ── Metas ───────────────────────────────────────────────── */}
      {ctx.goalsSummary.length > 0 && (
        <div className="px-5 mb-7">
          <Row label="Metas" href="/goals" />
          <div className="space-y-2">
            {ctx.goalsSummary.slice(0, 2).map((g) => {
              const barColor = g.status === "completada" ? "bg-purple-400"
                : g.status === "en_camino" ? "bg-emerald-400"
                : g.status === "atrasada"  ? "bg-amber-400" : "bg-red-400";
              return (
                <div key={g.id} className="bg-card border border-border rounded-xl px-4 py-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[12px] font-medium truncate flex-1 mr-3">{g.title}</p>
                    <span className="text-[13px] font-bold tabular-nums">{g.progress}%</span>
                  </div>
                  <div className="h-1 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={cn("h-full rounded-full progress-fill", barColor)}
                      style={{ width: `${Math.min(100, g.progress)}%` }}
                    />
                  </div>
                  {g.daysLeft !== null && (
                    <p className="text-[10px] text-muted-foreground mt-1.5">{g.daysLeft}d restantes</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Stock crítico ────────────────────────────────────────── */}
      {(ctx.outOfStock.length > 0 || ctx.criticalStock.length > 0) && (
        <div className="px-5 mb-7">
          <Row label="Stock" href="/products" />
          <div className="space-y-1.5">
            {ctx.outOfStock.slice(0, 2).map((p) => (
              <a
                key={p.id}
                href="/products"
                className="flex items-center gap-3 bg-card border border-red-500/20 rounded-xl px-4 py-3 active:opacity-70 transition-opacity"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
                <p className="text-[12px] flex-1 truncate">{p.name}</p>
                <span className="text-[10px] text-red-400 font-semibold">AGOTADO</span>
              </a>
            ))}
            {ctx.criticalStock.slice(0, 2).map((p) => (
              <a
                key={p.id}
                href="/products"
                className="flex items-center gap-3 bg-card border border-amber-500/20 rounded-xl px-4 py-3 active:opacity-70 transition-opacity"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <p className="text-[12px] flex-1 truncate">{p.name}</p>
                <span className="text-[10px] text-amber-400 font-semibold">~{p.daysLeft}d</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* ── Insight ─────────────────────────────────────────────── */}
      {insights.length > 0 && (
        <div className="px-5 mb-2">
          <Row label="Insight" href="/centro" />
          <a
            href={insights[0].actionHref ?? "#"}
            className="flex items-start gap-3 bg-card border border-border rounded-xl px-4 py-3.5 active:opacity-70 transition-opacity"
          >
            <span className="text-base flex-shrink-0 mt-0.5">
              {insights[0].impact === "alto" ? "🔴" : insights[0].impact === "medio" ? "🟡" : "🟢"}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-medium leading-snug">{insights[0].headline}</p>
              <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                {insights[0].body}
              </p>
            </div>
            <ChevronRight size={12} className="text-muted-foreground flex-shrink-0 mt-1" />
          </a>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────

const Row = memo(function Row({ label, href }: { label: string; href?: string }) {
  return (
    <div className="flex items-center justify-between mb-2.5">
      <p className="text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-widest">
        {label}
      </p>
      {href && (
        <a href={href} className="text-[11px] text-primary/80 font-medium">
          Ver todo →
        </a>
      )}
    </div>
  );
});

const HeroKPI = memo(function HeroKPI({
  label, value, sub, trend, highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  trend?: "up" | "down";
  highlight?: boolean;
}) {
  return (
    <div className={cn(
      "rounded-2xl px-4 py-4 border",
      highlight
        ? "bg-primary/8 border-primary/20"
        : "bg-card border-border"
    )}>
      <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-2">
        {label}
      </p>
      <p className={cn(
        "text-[26px] font-bold tracking-tight leading-none",
        highlight ? "text-primary" : "text-foreground"
      )}>
        {value}
      </p>
      <div className="flex items-center gap-1 mt-1.5">
        {trend === "up" && <TrendingUp size={10} className="text-emerald-400" />}
        {trend === "down" && <TrendingDown size={10} className="text-muted-foreground/50" />}
        {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
      </div>
    </div>
  );
});
