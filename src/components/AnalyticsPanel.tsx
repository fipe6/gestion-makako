import { useState, useMemo } from "react";
import { useStore } from "@/lib/store";
import { cn, formatCurrencyCompact } from "@/lib/utils";
import {
  generateRecommendations, computeSystemScore, computeMetrics,
  getActedIds, recordRecAction, getRecHistory,
  REC_TYPE_ICONS, REC_TYPE_LABELS, REC_PRIORITY_COLORS, REC_PRIORITY_BORDER,
  SCORE_COLORS,
  type Recommendation, type RecommendationType, type RecommendationPriority,
} from "@/lib/analytics";
import {
  Brain, Zap, TrendingUp, TrendingDown, Package, Target,
  CheckCircle2, X, ChevronRight, Sparkles, RefreshCw,
  BarChart2, Clock, History,
} from "lucide-react";

type FilterType = "todas" | RecommendationType;

export default function AnalyticsPanel() {
  const { products, sales, goals, tasks, movements } = useStore();
  const [actedIds, setActedIds] = useState<Set<string>>(() => getActedIds());
  const [typeFilter, setTypeFilter] = useState<FilterType>("todas");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const recs = useMemo(
    () => generateRecommendations(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );

  const score = useMemo(
    () => computeSystemScore(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );

  const metrics = useMemo(
    () => computeMetrics(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );

  const activeRecs = recs.filter((r) => !actedIds.has(r.id));
  const filtered = activeRecs.filter((r) => typeFilter === "todas" || r.type === typeFilter);
  const history = getRecHistory().slice(0, 10);

  const scoreMeta = SCORE_COLORS[score.level];

  const TYPE_FILTERS: FilterType[] = ["todas", "ventas", "stock", "metas", "productividad", "financiero", "operaciones"];

  function handleAction(id: string, action: "aplicada" | "descartada") {
    recordRecAction(id, action);
    setActedIds(getActedIds());
  }

  function handleRefresh() {
    localStorage.removeItem("makako-rec-history-v1");
    setActedIds(new Set());
  }

  return (
    <div className="h-full overflow-y-auto pb-8 space-y-4">
      {/* System Score */}
      <div className="px-4">
        <div className={cn("rounded-2xl border p-4", scoreMeta.bg)}>
          <div className="flex items-center gap-4 mb-3">
            {/* Score ring */}
            <div className="relative flex-shrink-0">
              <svg width="72" height="72" viewBox="0 0 72 72">
                <circle cx="36" cy="36" r="30" fill="none" stroke="currentColor" strokeWidth="6" className="text-border opacity-30" />
                <circle cx="36" cy="36" r="30" fill="none" strokeWidth="6"
                  strokeDasharray={`${(score.total / 100) * 188.5} 188.5`}
                  strokeLinecap="round" transform="rotate(-90 36 36)"
                  className={scoreMeta.ring} stroke="currentColor"
                  style={{ transition: "stroke-dasharray 0.6s ease" }}
                />
              </svg>
              <span className={cn("absolute inset-0 flex items-center justify-center text-xl font-bold", scoreMeta.label)}>
                {score.total}
              </span>
            </div>
            <div>
              <p className={cn("text-base font-bold capitalize", scoreMeta.label)}>
                Sistema {score.level}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">Score de salud operativa</p>
              <div className="flex items-center gap-1.5 mt-2">
                <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", scoreMeta.bg, scoreMeta.label)}>
                  {score.total}/100
                </span>
                <span className="text-xs text-muted-foreground">{activeRecs.length} recomendaciones activas</span>
              </div>
            </div>
          </div>

          {/* Breakdown bars */}
          <div className="space-y-2">
            {score.breakdown.map((b) => (
              <div key={b.label}>
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs text-muted-foreground">{b.label}</span>
                  <span className="text-xs font-medium">{b.score}/{b.max}</span>
                </div>
                <div className="h-1.5 bg-border/40 rounded-full overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all duration-700", scoreMeta.bar)}
                    style={{ width: `${(b.score / b.max) * 100}%` }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground/70 mt-0.5">{b.note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Key metrics row */}
      <div className="px-4">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Métricas clave — últimos 30 días</h2>
        <div className="grid grid-cols-2 gap-2">
          <MetricCard
            icon={<TrendingUp size={14} className="text-emerald-400" />}
            label="Ventas 30d"
            value={metrics.totalRevenueLast30 > 0 ? `$${formatCurrencyCompact(metrics.totalRevenueLast30)}` : "Sin datos"}
            sub={metrics.avgMarginPct > 0 ? `Margen: ${metrics.avgMarginPct.toFixed(0)}%` : "—"}
            trend={metrics.totalRevenueLast7 > metrics.totalRevenuePrev7 ? "up" : metrics.totalRevenuePrev7 > 0 ? "down" : null}
          />
          <MetricCard
            icon={<Package size={14} className="text-blue-400" />}
            label="Mejor vendido"
            value={metrics.bestSellerName !== "—" ? metrics.bestSellerName : "Sin ventas"}
            sub={metrics.bestSellerRevenue > 0 ? `$${formatCurrencyCompact(metrics.bestSellerRevenue)}` : "—"}
          />
          <MetricCard
            icon={<Target size={14} className="text-amber-400" />}
            label="Metas activas"
            value={`${metrics.goalsOnTrack} en camino`}
            sub={metrics.goalsOverdue > 0 ? `${metrics.goalsOverdue} atrasadas` : "Sin atrasos"}
            warn={metrics.goalsOverdue > 0}
          />
          <MetricCard
            icon={<Zap size={14} className="text-primary" />}
            label="Productividad"
            value={`${metrics.tasksDone} completadas hoy`}
            sub={metrics.tasksOverdue > 0 ? `${metrics.tasksOverdue} vencidas` : "Al día"}
            warn={metrics.tasksOverdue > 0}
          />
        </div>
      </div>

      {/* Recommendations */}
      <div className="px-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <Brain size={12} className="text-primary" />
            Recomendaciones activas
          </h2>
          <button onClick={handleRefresh} className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
            <RefreshCw size={10} />Reiniciar
          </button>
        </div>

        {/* Type filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-1.5 mb-3 scrollbar-hide">
          {TYPE_FILTERS.map((t) => {
            const count = t === "todas" ? activeRecs.length : activeRecs.filter((r) => r.type === t).length;
            if (t !== "todas" && count === 0) return null;
            return (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={cn(
                  "flex-shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all whitespace-nowrap",
                  typeFilter === t ? "bg-primary/10 border-primary/30 text-primary" : "bg-secondary border-border text-muted-foreground"
                )}
              >
                {t !== "todas" && REC_TYPE_ICONS[t as RecommendationType]}
                {t === "todas" ? "Todas" : REC_TYPE_LABELS[t as RecommendationType]}
                {count > 0 && <span className={cn("text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center", typeFilter === t ? "bg-primary/20" : "bg-border")}>{count}</span>}
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 size={40} className="text-emerald-400/30 mb-2" />
              <p className="text-sm font-medium text-emerald-400">Sin recomendaciones activas</p>
              <p className="text-xs text-muted-foreground mt-1">Tu sistema está operando bien en esta categoría</p>
            </div>
          ) : (
            filtered.map((r) => (
              <RecCard
                key={r.id}
                rec={r}
                expanded={expandedId === r.id}
                onExpand={() => setExpandedId(expandedId === r.id ? null : r.id)}
                onApply={() => handleAction(r.id, "aplicada")}
                onDiscard={() => handleAction(r.id, "descartada")}
              />
            ))
          )}
        </div>
      </div>

      {/* AI Readiness */}
      <div className="px-4">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1.5">
          <Sparkles size={12} className="text-amber-400" />
          Integraciones IA futuras
        </h2>
        <div className="space-y-2">
          {[
            { name: "OpenAI GPT-4o", desc: "Análisis predictivo y recomendaciones personalizadas", ready: activeRecs.filter((r) => r.aiReady).length },
            { name: "Claude Sonnet", desc: "Análisis de tendencias y detección de patrones", ready: activeRecs.filter((r) => r.aiReady).length },
            { name: "Análisis predictivo", desc: "Forecasting de ventas y stock para próximas 4 semanas", ready: 0 },
          ].map((ai) => (
            <div key={ai.name} className="flex items-center gap-3 bg-card border border-border rounded-xl px-3 py-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center flex-shrink-0">
                <Brain size={14} className="text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium">{ai.name}</p>
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20">Próximamente</span>
                </div>
                <p className="text-[10px] text-muted-foreground truncate">{ai.desc}</p>
              </div>
              {ai.ready > 0 && (
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-bold text-amber-400">{ai.ready}</p>
                  <p className="text-[9px] text-muted-foreground">listas</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* History */}
      {history.length > 0 && (
        <div className="px-4">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full mb-2"
          >
            <History size={12} />
            Historial de recomendaciones
            <ChevronRight size={11} className={cn("ml-auto transition-transform", showHistory && "rotate-90")} />
          </button>
          {showHistory && (
            <div className="space-y-1.5">
              {history.map((h, i) => {
                const original = recs.find((r) => r.id === h.id);
                return (
                  <div key={i} className="flex items-center gap-2 bg-secondary/30 border border-border rounded-xl px-3 py-2">
                    <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded-full", h.action === "aplicada" ? "bg-emerald-500/10 text-emerald-400" : "bg-slate-500/10 text-slate-400")}>
                      {h.action === "aplicada" ? "✓ Aplicada" : "Descartada"}
                    </span>
                    <p className="text-xs text-muted-foreground truncate flex-1">{original?.title ?? h.id.split(":").slice(2).join(":") ?? "Recomendación"}</p>
                    <p className="text-[10px] text-muted-foreground flex-shrink-0">
                      {new Date(h.ts).toLocaleDateString("es-AR", { day: "2-digit", month: "short" })}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Rec Card ─────────────────────────────────────────────────
function RecCard({ rec, expanded, onExpand, onApply, onDiscard }: {
  rec: Recommendation; expanded: boolean;
  onExpand: () => void; onApply: () => void; onDiscard: () => void;
}) {
  return (
    <div className={cn("rounded-2xl border transition-all", REC_PRIORITY_BORDER[rec.priority])}>
      <div className="p-4">
        <div className="flex items-start gap-2.5">
          <span className="text-lg flex-shrink-0 mt-0.5">{REC_TYPE_ICONS[rec.type]}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold leading-tight">{rec.title}</p>
              <button onClick={onDiscard} className="p-0.5 text-muted-foreground/30 hover:text-muted-foreground flex-shrink-0">
                <X size={13} />
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{rec.reason}</p>

            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
              <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", REC_PRIORITY_COLORS[rec.priority])}>
                {rec.priority.charAt(0).toUpperCase() + rec.priority.slice(1)}
              </span>
              <span className="text-xs text-muted-foreground">{REC_TYPE_LABELS[rec.type]}</span>
              {rec.aiReady && (
                <span className="text-xs text-amber-400 flex items-center gap-0.5">
                  <Sparkles size={9} />AI-ready
                </span>
              )}
            </div>

            <button onClick={onExpand} className="mt-2 flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
              <Brain size={10} />
              {expanded ? "Ocultar análisis" : "Ver análisis completo"}
              <ChevronRight size={10} className={cn("transition-transform", expanded && "rotate-90")} />
            </button>

            {expanded && (
              <div className="mt-3 space-y-2">
                <div className="bg-secondary/40 rounded-xl p-3">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1 font-medium">Acción sugerida</p>
                  <p className="text-xs text-foreground">{rec.suggestedAction}</p>
                </div>
                <div className="bg-emerald-500/5 border border-emerald-500/15 rounded-xl p-3">
                  <p className="text-[10px] text-emerald-400 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                    <TrendingUp size={9} />Impacto esperado
                  </p>
                  <p className="text-xs text-foreground">{rec.expectedImpact}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={onApply} className="flex-1 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl flex items-center justify-center gap-1">
                    <CheckCircle2 size={12} />Aplicado
                  </button>
                  <button onClick={onDiscard} className="flex-1 py-2 bg-secondary border border-border text-muted-foreground text-xs font-semibold rounded-xl">
                    Descartar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Metric Card ──────────────────────────────────────────────
function MetricCard({ icon, label, value, sub, trend, warn }: {
  icon: React.ReactNode; label: string; value: string; sub: string;
  trend?: "up" | "down" | null; warn?: boolean;
}) {
  return (
    <div className="bg-card border border-border rounded-xl p-3">
      <div className="flex items-center gap-2 mb-1.5">
        {icon}
        <p className="text-xs text-muted-foreground">{label}</p>
        {trend === "up" && <TrendingUp size={11} className="text-emerald-400 ml-auto" />}
        {trend === "down" && <TrendingDown size={11} className="text-red-400 ml-auto" />}
      </div>
      <p className="text-sm font-bold truncate">{value}</p>
      <p className={cn("text-xs mt-0.5", warn ? "text-amber-400" : "text-muted-foreground")}>{sub}</p>
    </div>
  );
}
