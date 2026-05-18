import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import {
  generateRecommendations, computeSystemScore, computeMetrics,
  recordRecAction, getActedIds,
  REC_TYPE_ICONS, REC_TYPE_LABELS, REC_PRIORITY_COLORS,
  SCORE_COLORS,
  type Recommendation, type RecommendationType,
} from "@/lib/analytics";
import { cn, formatCurrencyCompact } from "@/lib/utils";
import {
  Brain, Zap, ChevronRight, CheckCircle2, X, RefreshCw,
  TrendingUp, TrendingDown, AlertTriangle, Star, Lightbulb,
  BarChart2, Target, Clock, ArrowRight,
} from "lucide-react";

type Filter = "todas" | RecommendationType;

const FILTER_LABELS: Record<Filter, string> = {
  todas: "Todas",
  ventas: "Ventas", stock: "Stock", metas: "Metas",
  productividad: "Productividad", financiero: "Financiero", operaciones: "Operaciones",
};

const PRIORITY_ORDER = { critica: 0, urgente: 1, importante: 2, normal: 3 };

export default function Insights() {
  const { products, sales, goals, tasks, movements } = useStore();
  const [filter, setFilter] = useState<Filter>("todas");
  const [actedIds, setActedIds] = useState(() => getActedIds());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showActed, setShowActed] = useState(false);

  const recs = useMemo(() =>
    generateRecommendations(products, sales, goals, tasks, movements),
  [products, sales, goals, tasks, movements]);

  const score = useMemo(() =>
    computeSystemScore(products, sales, goals, tasks, movements),
  [products, sales, goals, tasks, movements]);

  const metrics = useMemo(() =>
    computeMetrics(products, sales, goals, tasks, movements),
  [products, sales, goals, tasks, movements]);

  const filtered = recs
    .filter((r) => filter === "todas" || r.type === filter)
    .filter((r) => showActed || !actedIds.has(r.id));

  const pending  = recs.filter((r) => !actedIds.has(r.id));
  const critical = pending.filter((r) => r.priority === "critica" || r.priority === "urgente");
  const scoreColors = SCORE_COLORS[score.level];

  function act(id: string, action: "aplicada" | "descartada") {
    recordRecAction(id, action);
    setActedIds(getActedIds());
  }

  const filters = (Object.keys(FILTER_LABELS) as Filter[]).filter((f) =>
    f === "todas" || recs.some((r) => r.type === f)
  );

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Brain size={20} className="text-primary" />Insights
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Análisis estratégico · Recomendaciones operativas</p>
          </div>
          <button
            onClick={() => setActedIds(getActedIds())}
            className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground transition-colors"
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* Score + summary */}
      <div className="px-4 mb-4">
        <div className={cn("rounded-2xl border p-4", scoreColors.bg)}>
          <div className="flex items-center gap-4">
            {/* Score ring */}
            <div className="flex-shrink-0 text-center w-16">
              <p className={cn("text-4xl font-bold leading-none", scoreColors.ring)}>{score.total}</p>
              <p className={cn("text-[10px] font-semibold mt-1 uppercase tracking-wide", scoreColors.label)}>
                {score.level}
              </p>
            </div>
            <div className="w-px h-12 bg-current opacity-10" />
            <div className="flex-1 space-y-1.5">
              {score.breakdown.map((b) => {
                const pct = Math.round((b.score / b.max) * 100);
                return (
                  <div key={b.label} className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground w-14 flex-shrink-0">{b.label}</span>
                    <div className="flex-1 h-1 bg-black/20 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full", scoreColors.bar)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold w-8 text-right">{b.score}/{b.max}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Quick metrics strip */}
      <div className="px-4 mb-4">
        <div className="grid grid-cols-4 gap-2">
          <MetricChip emoji="💰" label="30d" value={formatCurrencyCompact(metrics.totalRevenueLast30)} />
          <MetricChip emoji="📦" label="Críticos" value={String(metrics.criticalStockCount + metrics.outOfStockCount)}
            alert={metrics.criticalStockCount + metrics.outOfStockCount > 0} />
          <MetricChip emoji="🎯" label="Metas" value={`${metrics.goalsOnTrack}/${metrics.goalsTotal}`}
            alert={metrics.goalsOverdue > 0} />
          <MetricChip emoji="⚡" label="Alertas" value={String(critical.length)}
            alert={critical.length > 0} />
        </div>
      </div>

      {/* Pending count */}
      {pending.length > 0 && (
        <div className="px-4 mb-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{pending.length}</span> recomendaciones activas
              {critical.length > 0 && (
                <span className="ml-1 text-red-400">· {critical.length} urgentes</span>
              )}
            </p>
            <button
              onClick={() => setShowActed(!showActed)}
              className="text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              {showActed ? "Ocultar aplicadas" : "Ver todas"}
            </button>
          </div>
        </div>
      )}

      {/* Type filter */}
      {filters.length > 2 && (
        <div className="px-4 mb-4">
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {filters.map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={cn("flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium transition-all border",
                  filter === f
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-secondary text-muted-foreground border-border"
                )}>
                {f !== "todas" && <span className="mr-1">{REC_TYPE_ICONS[f]}</span>}
                {FILTER_LABELS[f]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recommendations list */}
      <div className="px-4 space-y-3">
        {filtered.length === 0 && (
          <div className="flex flex-col items-center py-14 text-center">
            <CheckCircle2 size={44} className="text-emerald-400/30 mb-3" />
            <p className="text-sm font-semibold text-emerald-400">Sistema operando correctamente</p>
            <p className="text-xs text-muted-foreground mt-1">Sin recomendaciones activas en esta categoría</p>
          </div>
        )}

        {filtered.map((rec) => (
          <RecCard
            key={rec.id}
            rec={rec}
            acted={actedIds.has(rec.id)}
            expanded={expanded === rec.id}
            onExpand={() => setExpanded(expanded === rec.id ? null : rec.id)}
            onApply={() => act(rec.id, "aplicada")}
            onDiscard={() => act(rec.id, "descartada")}
          />
        ))}
      </div>

      {/* AI future note */}
      <div className="mx-4 mt-4 bg-primary/5 border border-primary/15 rounded-2xl p-4">
        <div className="flex items-start gap-3">
          <Brain size={16} className="text-primary flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-primary">Arquitectura IA preparada</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Este motor de recomendaciones está diseñado para conectarse con IA generativa. Cada insight marcado como "AI Ready" puede ser enriquecido con análisis estratégico profundo, predicciones y planes de acción detallados.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {["Análisis predictivo", "Asistente CEO", "Proyecciones IA", "Comandos por voz"].map((f) => (
                <span key={f} className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  {f}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────

function RecCard({ rec, acted, expanded, onExpand, onApply, onDiscard }: {
  rec: Recommendation;
  acted: boolean;
  expanded: boolean;
  onExpand: () => void;
  onApply: () => void;
  onDiscard: () => void;
}) {
  const prioStyle = REC_PRIORITY_COLORS[rec.priority];
  const typeEmoji = REC_TYPE_ICONS[rec.type];

  return (
    <div className={cn(
      "bg-card border rounded-2xl overflow-hidden transition-all",
      acted ? "opacity-50 border-border" : rec.priority === "critica"
        ? "border-red-500/30" : rec.priority === "urgente"
        ? "border-amber-500/30" : "border-border"
    )}>
      <button onClick={onExpand} className="w-full text-left p-4">
        <div className="flex items-start gap-3">
          <div className={cn("text-sm px-2 py-1 rounded-lg border flex-shrink-0 font-semibold", prioStyle)}>
            {typeEmoji}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <p className="text-sm font-semibold">{rec.title}</p>
              {rec.aiReady && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold flex-shrink-0">
                  AI Ready
                </span>
              )}
              {acted && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex-shrink-0">
                  Aplicada
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground line-clamp-2">{rec.reason}</p>
          </div>
          <ChevronRight size={14} className={cn("text-muted-foreground flex-shrink-0 mt-0.5 transition-transform", expanded && "rotate-90")} />
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 border-t border-border/50 pt-3 space-y-3">
          {/* Suggested action */}
          <div className="bg-primary/5 border border-primary/10 rounded-xl px-3 py-2.5">
            <p className="text-[10px] font-semibold text-primary uppercase tracking-wide mb-1 flex items-center gap-1">
              <Zap size={9} />Acción recomendada
            </p>
            <p className="text-xs text-foreground leading-relaxed">{rec.suggestedAction}</p>
          </div>

          {/* Expected impact */}
          <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl px-3 py-2.5">
            <p className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wide mb-1 flex items-center gap-1">
              <TrendingUp size={9} />Impacto esperado
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">{rec.expectedImpact}</p>
          </div>

          {/* Type + priority */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-secondary border border-border text-muted-foreground">
              {typeEmoji} {REC_TYPE_LABELS[rec.type]}
            </span>
            <span className={cn("text-[10px] px-2 py-0.5 rounded-full border font-semibold", prioStyle)}>
              {rec.priority}
            </span>
          </div>

          {/* Actions */}
          {!acted && (
            <div className="flex gap-2">
              <button onClick={onDiscard}
                className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-secondary border border-border text-xs text-muted-foreground hover:text-foreground transition-colors">
                <X size={12} />Descartar
              </button>
              <button onClick={onApply}
                className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium transition-all active:scale-95">
                <CheckCircle2 size={12} />Aplicar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MetricChip({ emoji, label, value, alert }: {
  emoji: string; label: string; value: string; alert?: boolean;
}) {
  return (
    <div className={cn(
      "bg-card border rounded-xl px-2 py-2 text-center",
      alert ? "border-amber-500/30" : "border-border"
    )}>
      <p className="text-sm">{emoji}</p>
      <p className={cn("text-sm font-bold leading-tight", alert ? "text-amber-400" : "text-foreground")}>{value}</p>
      <p className="text-[9px] text-muted-foreground">{label}</p>
    </div>
  );
}
