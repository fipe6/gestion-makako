import { useState, useMemo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, formatCurrency, formatCurrencyCompact } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  Target, Plus, Pencil, Trash2, Zap, ChevronRight, Trophy, AlertTriangle, Clock,
} from "lucide-react";
import GoalModal from "@/components/GoalModal";
import type { Goal, GoalCategory, GoalStatus } from "@/lib/types";
import {
  GOAL_CATEGORY_LABELS, GOAL_CATEGORY_ICONS, GOAL_CATEGORY_COLORS,
  GOAL_STATUS_LABELS, GOAL_STATUS_COLORS,
  GOAL_PRIORITY_COLORS,
  computeGoalProgress, computeGoalStatus, getDaysUntilDeadline,
} from "@/lib/types";

type FilterStatus = "todas" | GoalStatus;
type FilterCat = "todas" | GoalCategory;

const PROGRESS_BAR_COLORS: Record<string, string> = {
  completada: "bg-emerald-400",
  critica: "bg-red-400",
  atrasada: "bg-amber-400",
  en_progreso: "bg-primary",
  pendiente: "bg-slate-500",
};

export default function Goals() {
  usePageTracking("metas", "Metas");
  const { goals, sales, products, deleteGoal } = useStore();
  const [showModal, setShowModal] = useState(false);
  const [editGoal, setEditGoal] = useState<Goal | undefined>();
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("todas");
  const [filterCat, setFilterCat] = useState<FilterCat>("todas");

  // Compute effective values for auto-tracked goals
  const goalsWithLive = useMemo(() => {
    return goals.map((g) => {
      let liveValue = g.currentValue;
      if (g.autoTrack) {
        if (g.category === "ventas") {
          const from = new Date(g.createdAt);
          liveValue = sales
            .filter((s) => new Date(s.date + "T12:00:00") >= from)
            .reduce((sum, s) => sum + s.totalRevenue, 0);
        } else if (g.category === "inventario") {
          liveValue = products.reduce((sum, p) => sum + p.stock, 0);
        }
      }
      const progress = g.targetValue > 0 ? Math.min(100, Math.round((liveValue / g.targetValue) * 100)) : 0;
      const status = computeGoalStatus(g, liveValue);
      return { ...g, currentValue: liveValue, progress, status };
    });
  }, [goals, sales, products]);

  // Summary stats
  const activeGoals = goalsWithLive.filter((g) => g.status !== "completada");
  const completedGoals = goalsWithLive.filter((g) => g.status === "completada");
  const criticalGoals = goalsWithLive.filter((g) => g.status === "critica" || g.status === "atrasada");
  const overallProgress = goalsWithLive.length > 0
    ? Math.round(goalsWithLive.reduce((sum, g) => sum + g.progress, 0) / goalsWithLive.length)
    : 0;

  // Upcoming deadlines (next 7 days, not completed)
  const upcoming = goalsWithLive
    .filter((g) => {
      if (g.status === "completada" || !g.deadline) return false;
      const days = getDaysUntilDeadline(g.deadline);
      return days !== null && days >= 0 && days <= 7;
    })
    .sort((a, b) => (getDaysUntilDeadline(a.deadline) ?? 0) - (getDaysUntilDeadline(b.deadline) ?? 0));

  // Filtered list
  const filtered = goalsWithLive.filter((g) => {
    const matchStatus = filterStatus === "todas" || g.status === filterStatus;
    const matchCat = filterCat === "todas" || g.category === filterCat;
    return matchStatus && matchCat;
  });

  // Sort: critica first, then atrasada, then by days remaining
  const sorted = [...filtered].sort((a, b) => {
    const order: Record<GoalStatus, number> = { critica: 0, atrasada: 1, en_progreso: 2, pendiente: 3, completada: 4 };
    return order[a.status] - order[b.status];
  });

  function openEdit(g: Goal) {
    setEditGoal(g);
    setShowModal(true);
  }

  function openNew() {
    setEditGoal(undefined);
    setShowModal(true);
  }

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Esta meta será eliminada permanentemente.", variant: "danger" });
    if (!ok) return;
    await deleteGoal(id);
    toast.success("Meta eliminada");
  }

  const STATUS_FILTERS: { value: FilterStatus; label: string }[] = [
    { value: "todas", label: "Todas" },
    { value: "critica", label: "Críticas" },
    { value: "en_progreso", label: "En curso" },
    { value: "completada", label: "Listas" },
    { value: "atrasada", label: "Atrasadas" },
  ];

  const activeCats = useMemo(() => {
    const cats = new Set(goals.map((g) => g.category));
    return Array.from(cats) as GoalCategory[];
  }, [goals]);

  return (
    <div className="page-transition pb-6">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Target size={20} className="text-primary" />
              Metas
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Centro operativo inteligente</p>
          </div>
          <button
            onClick={openNew}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold active:scale-95 transition-all"
          >
            <Plus size={15} />
            Nueva
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      {goalsWithLive.length > 0 && (
        <div className="px-4 mb-4">
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="grid grid-cols-4 gap-2 mb-3">
              <KpiMini label="Activas" value={String(activeGoals.length)} color="text-foreground" />
              <KpiMini label="Listas" value={String(completedGoals.length)} color="text-emerald-400" icon={<Trophy size={11} />} />
              <KpiMini label="Críticas" value={String(criticalGoals.length)} color={criticalGoals.length > 0 ? "text-red-400" : "text-muted-foreground"} icon={<AlertTriangle size={11} />} />
              <KpiMini label="Progreso" value={`${overallProgress}%`} color="text-primary" />
            </div>
            {/* Overall progress bar */}
            <div className="h-2 bg-secondary rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-primary to-emerald-400 rounded-full transition-all duration-700"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">{overallProgress}% cumplimiento general · {goalsWithLive.length} metas</p>
          </div>
        </div>
      )}

      {/* Upcoming deadlines */}
      {upcoming.length > 0 && (
        <div className="px-4 mb-4">
          <h3 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
            <Clock size={11} /> VENCEN PRONTO
          </h3>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-0 scrollbar-hide">
            {upcoming.map((g) => {
              const days = getDaysUntilDeadline(g.deadline);
              return (
                <div
                  key={g.id}
                  className={cn(
                    "flex-shrink-0 bg-card border rounded-xl px-3 py-2.5 min-w-[150px] cursor-pointer active:scale-95 transition-all",
                    g.status === "critica" ? "border-red-500/30" : "border-amber-500/30"
                  )}
                  onClick={() => openEdit(g)}
                >
                  <p className="text-xs font-medium truncate">{g.title}</p>
                  <p className={cn("text-xs mt-0.5 font-semibold", days === 0 ? "text-red-400" : "text-amber-400")}>
                    {days === 0 ? "¡Vence hoy!" : `${days}d restantes`}
                  </p>
                  <div className="mt-1.5 h-1 bg-secondary rounded-full overflow-hidden">
                    <div className="h-full bg-amber-400 rounded-full" style={{ width: `${g.progress}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Status filter */}
      <div className="px-4 mb-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilterStatus(f.value)}
              className={cn(
                "flex-shrink-0 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all",
                filterStatus === f.value
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-secondary border-border text-muted-foreground"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category filter */}
      {activeCats.length > 1 && (
        <div className="px-4 mb-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
            <button
              onClick={() => setFilterCat("todas")}
              className={cn(
                "flex-shrink-0 px-3 py-1 rounded-xl border text-xs font-medium transition-all",
                filterCat === "todas"
                  ? "bg-card border-border text-foreground"
                  : "bg-secondary/50 border-transparent text-muted-foreground"
              )}
            >
              Todas
            </button>
            {activeCats.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={cn(
                  "flex-shrink-0 px-3 py-1 rounded-xl border text-xs font-medium transition-all flex items-center gap-1",
                  filterCat === cat
                    ? cn(GOAL_CATEGORY_COLORS[cat], "border-current/30")
                    : "bg-secondary/50 border-transparent text-muted-foreground"
                )}
              >
                {GOAL_CATEGORY_ICONS[cat]} {GOAL_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Goals list */}
      <div className="px-4 space-y-3">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Target size={48} className="text-muted-foreground/20 mb-4" />
            <p className="text-sm font-medium text-muted-foreground">
              {goals.length === 0 ? "Sin metas aún" : "Sin metas en este filtro"}
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1 mb-4">
              {goals.length === 0 ? "Creá tu primera meta para comenzar a trackear tu progreso" : "Cambiá el filtro para ver otras metas"}
            </p>
            {goals.length === 0 && (
              <button
                onClick={openNew}
                className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl"
              >
                Crear primera meta
              </button>
            )}
          </div>
        ) : (
          sorted.map((goal) => <GoalCard key={goal.id} goal={goal} onEdit={() => openEdit(goal)} onDelete={() => handleDelete(goal.id)} />)
        )}
      </div>

      {showModal && (
        <GoalModal
          onClose={() => { setShowModal(false); setEditGoal(undefined); }}
          editGoal={editGoal}
        />
      )}
    </div>
  );
}

function GoalCard({
  goal, onEdit, onDelete,
}: {
  goal: Goal & { progress: number; status: GoalStatus };
  onEdit: () => void;
  onDelete: () => void;
}) {
  const days = getDaysUntilDeadline(goal.deadline);
  const isOverdue = days !== null && days < 0;
  const barColor = PROGRESS_BAR_COLORS[goal.status] ?? "bg-primary";
  const priorityDot = GOAL_PRIORITY_COLORS[goal.priority];

  return (
    <div className={cn(
      "bg-card border rounded-2xl p-4 transition-all",
      goal.status === "critica" ? "border-red-500/30 bg-red-500/3"
      : goal.status === "atrasada" ? "border-amber-500/30"
      : goal.status === "completada" ? "border-emerald-500/20"
      : "border-border"
    )}>
      {/* Top row */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", priorityDot)} />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">{goal.title}</p>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", GOAL_CATEGORY_COLORS[goal.category])}>
                {GOAL_CATEGORY_ICONS[goal.category]} {GOAL_CATEGORY_LABELS[goal.category]}
              </span>
              <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", GOAL_STATUS_COLORS[goal.status])}>
                {GOAL_STATUS_LABELS[goal.status]}
              </span>
              {goal.autoTrack && (
                <span className="text-xs text-primary flex items-center gap-0.5">
                  <Zap size={9} />auto
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button onClick={onEdit} className="p-1.5 text-muted-foreground/50 hover:text-primary transition-colors">
            <Pencil size={13} />
          </button>
          <button onClick={onDelete} className="p-1.5 text-muted-foreground/50 hover:text-red-400 transition-colors">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Progress */}
      <div className="mb-2">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs text-muted-foreground">
            {goal.unit === "$"
              ? `${formatCurrencyCompact(goal.currentValue)} / ${formatCurrencyCompact(goal.targetValue)}`
              : `${goal.currentValue.toLocaleString()} / ${goal.targetValue.toLocaleString()} ${goal.unit}`}
          </span>
          <span className={cn(
            "text-sm font-bold",
            goal.status === "completada" ? "text-emerald-400"
            : goal.status === "critica" || goal.status === "atrasada" ? "text-red-400"
            : "text-primary"
          )}>
            {goal.progress}%
          </span>
        </div>
        <div className="h-2 bg-secondary rounded-full overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all duration-500", barColor)}
            style={{ width: `${goal.progress}%` }}
          />
        </div>
      </div>

      {/* Footer */}
      {(goal.deadline || goal.notes) && (
        <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-2">
          {goal.deadline ? (
            <p className={cn("text-xs", isOverdue ? "text-red-400" : days !== null && days <= 3 ? "text-amber-400" : "text-muted-foreground")}>
              {isOverdue
                ? `Venció hace ${Math.abs(days!)} días`
                : days === 0 ? "Vence hoy"
                : days !== null ? `${days}d restantes`
                : goal.deadline}
            </p>
          ) : <span />}
          {goal.notes && (
            <p className="text-xs text-muted-foreground/60 truncate max-w-[60%] text-right">{goal.notes}</p>
          )}
        </div>
      )}
    </div>
  );
}

function KpiMini({ label, value, color, icon }: { label: string; value: string; color: string; icon?: React.ReactNode }) {
  return (
    <div className="text-center">
      <p className={cn("text-xl font-bold flex items-center justify-center gap-1", color)}>
        {icon}{value}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
