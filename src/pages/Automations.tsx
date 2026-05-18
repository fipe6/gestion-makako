import { useState, useMemo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, formatCurrencyCompact } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  generateAlerts, getDismissedIds, dismissAlert, clearDismissed,
  getSystemHealth, PRIORITY_LABELS, PRIORITY_COLORS, PRIORITY_BORDER,
  TYPE_ICONS,
  type GeneratedAlert, type AutomationPriority,
} from "@/lib/automations";
import { generateAutoTaskSuggestions, RULE_DESCRIPTIONS, type AutoTaskSuggestion } from "@/lib/autoTasks";
import { computePriorityActions, getUrgencyLabel, getUrgencyColor } from "@/lib/priorityEngine";
import type { Task } from "@/lib/types";
import { TASK_CATEGORY_ICONS } from "@/lib/types";
import TaskModal from "@/components/TaskModal";
import AnalyticsPanel from "@/components/AnalyticsPanel";
import { useCalendar } from "@/lib/useCalendar";
import { loadCalendarSession, createAlertCalendarEvent } from "@/lib/googleCalendar";
import {
  Zap, CheckCircle2, X, RefreshCw, Calendar, MessageSquare,
  ChevronRight, Shield, Activity, Plus, Brain, Lightbulb,
  BookOpen, Clock, ArrowRight, Star, Package,
} from "lucide-react";

type FilterPriority = "todas" | AutomationPriority;
type CentroTab = "alertas" | "sugerencias" | "analisis";

const ALERT_TO_CATEGORY: Record<string, Task["category"]> = {
  producto_agotado: "inventario", stock_critico: "inventario", stock_bajo: "inventario",
  ventas_bajas: "ventas", meta_atrasada: "ventas", meta_critica: "ventas",
  ritmo_insuficiente: "ventas", sin_ventas_recientes: "ventas", meta_en_riesgo: "ventas",
};

export default function Automations() {
  usePageTracking("centro", "Centro Operativo");
  const { products, sales, goals, movements, tasks } = useStore();
  const [tab, setTab] = useState<CentroTab>("sugerencias");
  const [dismissed, setDismissed] = useState<Set<string>>(() => getDismissedIds());
  const [filter, setFilter] = useState<FilterPriority>("todas");
  const [showResolved, setShowResolved] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [taskDraft, setTaskDraft] = useState<Partial<Task> | null>(null);
  const [calSynced, setCalSynced] = useState<Set<string>>(new Set());
  const calendarConnected = !!loadCalendarSession();
  const { syncTask } = useCalendar();

  const allAlerts = useMemo(
    () => generateAlerts(products, sales, goals, movements),
    [products, sales, goals, movements]
  );

  const suggestions = useMemo(
    () => generateAutoTaskSuggestions(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );

  const priorityActions = useMemo(
    () => computePriorityActions(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );

  const activeAlerts = allAlerts.filter((a) => !dismissed.has(a.id));
  const resolvedAlerts = allAlerts.filter((a) => dismissed.has(a.id));
  const filtered = activeAlerts.filter((a) => filter === "todas" || a.priority === filter);
  const health = getSystemHealth(activeAlerts);

  const criticalCount = activeAlerts.filter((a) => a.priority === "critica").length;
  const urgentCount = activeAlerts.filter((a) => a.priority === "urgente").length;
  const importantCount = activeAlerts.filter((a) => a.priority === "importante").length;

  const newSuggestions = suggestions.filter((s) => !s.alreadyExists);
  const totalBadge = activeAlerts.length + newSuggestions.length;

  function handleDismiss(id: string) { dismissAlert(id); setDismissed(getDismissedIds()); }
  function handleRestore(id: string) {
    const ids = getDismissedIds(); ids.delete(id);
    localStorage.setItem("makako-dismissed-alerts-v1", JSON.stringify([...ids]));
    setDismissed(new Set([...ids]));
  }
  function handleRefresh() { clearDismissed(); setDismissed(new Set()); }
  async function handleClearAll() {
    const ok = await confirmDialog({ message: "Todas las alertas activas serán ignoradas.", title: "Ignorar alertas", confirmLabel: "Ignorar todas", variant: "warning" });
    if (!ok) return;
    activeAlerts.forEach((a) => dismissAlert(a.id));
    setDismissed(getDismissedIds());
    toast.info(`${activeAlerts.length} alerta${activeAlerts.length > 1 ? "s" : ""} ignorada${activeAlerts.length > 1 ? "s" : ""}`);
  }
  function handleCreateTask(alert: GeneratedAlert) {
    setTaskDraft({
      title: alert.suggestedAction.split("·")[0].trim(),
      description: alert.description,
      priority: alert.priority === "critica" ? "critica" : alert.priority === "urgente" ? "urgente" : alert.priority === "importante" ? "importante" : "normal",
      category: ALERT_TO_CATEGORY[alert.type] ?? "operaciones",
      origin: "automatico",
      sourceAlertId: alert.id,
      sourceAlertType: alert.type,
    });
  }
  function handleCreateFromSuggestion(s: AutoTaskSuggestion) {
    setTaskDraft({
      title: s.title,
      description: s.description,
      priority: s.priority,
      category: s.category,
      date: s.recommendedDate,
      estimatedMinutes: s.estimatedMinutes,
      origin: "automatico",
      sourceAlertId: s.id,
      sourceAlertType: s.ruleType,
    });
  }

  async function handleAddToCalendar(alert: GeneratedAlert) {
    if (!calendarConnected) {
      toast.warning("Conectá Google Calendar primero en la sección Calendar Sync");
      return;
    }
    try {
      await createAlertCalendarEvent(alert);
      setCalSynced((prev) => new Set([...prev, alert.id]));
      toast.success(`"${alert.title}" agregado al calendario`);
    } catch (err) {
      toast.error("No se pudo crear el evento. Reconectá Google Calendar.");
    }
  }

  const HEALTH_STYLES = {
    verde: { bg: "bg-emerald-500/10 border-emerald-500/30", dot: "bg-emerald-400", text: "text-emerald-400" },
    amarillo: { bg: "bg-amber-500/10 border-amber-500/30", dot: "bg-amber-400", text: "text-amber-400" },
    rojo: { bg: "bg-red-500/10 border-red-500/30", dot: "bg-red-400 animate-pulse", text: "text-red-400" },
  }[health.level];

  const FILTER_OPTIONS: { value: FilterPriority; label: string; count: number }[] = [
    { value: "todas", label: "Todas", count: activeAlerts.length },
    { value: "critica", label: "Críticas", count: criticalCount },
    { value: "urgente", label: "Urgentes", count: urgentCount },
    { value: "importante", label: "Importantes", count: importantCount },
  ];

  return (
    <div className="page-transition">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Zap size={20} className="text-primary" />
              Centro Operativo
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Automatizaciones · Análisis · Decisiones</p>
          </div>
          {tab === "alertas" && (
            <button onClick={handleRefresh} className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground transition-colors">
              <RefreshCw size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Tab switcher */}
      <div className="px-4 mb-4">
        <div className="flex bg-secondary rounded-xl p-0.5 border border-border gap-0.5">
          <TabBtn active={tab === "sugerencias"} onClick={() => setTab("sugerencias")} icon={<Lightbulb size={12} />} label="Sugerencias" badge={newSuggestions.length} />
          <TabBtn active={tab === "alertas"}     onClick={() => setTab("alertas")}     icon={<Zap size={12} />}       label="Alertas"     badge={activeAlerts.length} />
          <TabBtn active={tab === "analisis"}    onClick={() => setTab("analisis")}    icon={<Brain size={12} />}     label="Análisis" />
        </div>
      </div>

      {/* ── ANALYTICS TAB ── */}
      {tab === "analisis" && <AnalyticsPanel />}

      {/* ── ALERTS TAB ── */}
      {tab === "alertas" && (
        <div className="pb-8">
          {/* Health banner */}
          <div className="px-4 mb-4">
            <div className={cn("flex items-center gap-3 rounded-2xl border p-4", HEALTH_STYLES.bg)}>
              <div className={cn("w-3 h-3 rounded-full flex-shrink-0", HEALTH_STYLES.dot)} />
              <div className="flex-1">
                <p className={cn("text-sm font-semibold", HEALTH_STYLES.text)}>{health.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{health.description}</p>
              </div>
              <Activity size={18} className={HEALTH_STYLES.text} />
            </div>
          </div>

          {/* KPIs */}
          <div className="px-4 grid grid-cols-3 gap-2 mb-4">
            <MiniKpi label="Críticas" value={criticalCount} color={criticalCount > 0 ? "text-red-400" : "text-muted-foreground"} />
            <MiniKpi label="Urgentes" value={urgentCount} color={urgentCount > 0 ? "text-amber-400" : "text-muted-foreground"} />
            <MiniKpi label="Importantes" value={importantCount} color={importantCount > 0 ? "text-blue-400" : "text-muted-foreground"} />
          </div>

          {/* Filter chips */}
          <div className="px-4 mb-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
              {FILTER_OPTIONS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn("flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all",
                    filter === f.value ? "bg-primary/10 border-primary/30 text-primary" : "bg-secondary border-border text-muted-foreground"
                  )}
                >
                  {f.label}
                  {f.count > 0 && (
                    <span className={cn("text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center",
                      filter === f.value ? "bg-primary/20 text-primary" : "bg-border text-muted-foreground"
                    )}>
                      {f.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Alerts list */}
          <div className="px-4 space-y-2.5 mb-4">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <Shield size={48} className="text-emerald-400/30 mb-3" />
                <p className="text-sm font-semibold text-emerald-400">
                  {filter === "todas" ? "Sin alertas activas" : `Sin alertas ${PRIORITY_LABELS[filter as AutomationPriority]?.toLowerCase()}s`}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {filter === "todas" ? "Tu sistema está operando correctamente" : "Cambiá el filtro para ver otras alertas"}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeAlerts.length > 2 && filter === "todas" && (
                  <div className="flex justify-end">
                    <button onClick={handleClearAll} className="text-xs text-muted-foreground hover:text-foreground transition-colors">Ignorar todas</button>
                  </div>
                )}
                {filtered.map((alert) => (
                  <AlertCard
                    key={alert.id}
                    alert={alert}
                    onDismiss={() => handleDismiss(alert.id)}
                    onCreateTask={() => handleCreateTask(alert)}
                    onAddToCalendar={alert.calendarReady ? () => handleAddToCalendar(alert) : undefined}
                    calSynced={calSynced.has(alert.id)}
                    calendarConnected={calendarConnected}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Integrations */}
          <div className="px-4 mb-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Integraciones</h2>
              <a href="/integrations" className="text-xs text-primary">Ver todas →</a>
            </div>
            <div className="space-y-2">
              <IntegrationCard icon={<Calendar size={16} className="text-blue-400" />} title="Google Calendar" description="Sincronización automática de tareas y bloques" status="active" readyCount={activeAlerts.filter((a) => a.calendarReady).length} link="/calendar-sync" />
              <IntegrationCard icon={<MessageSquare size={16} className="text-emerald-400" />} title="WhatsApp" description="Alertas automáticas y notificaciones" status="pending" readyCount={activeAlerts.filter((a) => a.whatsappReady).length} link="/wa-notifs" />
              <IntegrationCard icon={<Zap size={16} className="text-amber-400" />} title="N8N Webhooks" description="Flujos de automatización personalizados" status="coming" readyCount={0} />
            </div>
          </div>

          {/* Resolved */}
          {resolvedAlerts.length > 0 && (
            <div className="px-4">
              <button onClick={() => setShowResolved(!showResolved)} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 w-full">
                <CheckCircle2 size={12} />
                {resolvedAlerts.length} alerta{resolvedAlerts.length > 1 ? "s" : ""} ignorada{resolvedAlerts.length > 1 ? "s" : ""}
                <ChevronRight size={12} className={cn("ml-auto transition-transform", showResolved && "rotate-90")} />
              </button>
              {showResolved && (
                <div className="space-y-2">
                  {resolvedAlerts.map((alert) => (
                    <div key={alert.id} className="flex items-center justify-between bg-secondary/30 border border-border rounded-xl px-3 py-2.5 opacity-60">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm">{TYPE_ICONS[alert.type]}</span>
                        <p className="text-xs text-muted-foreground truncate">{alert.title}</p>
                      </div>
                      <button onClick={() => handleRestore(alert.id)} className="text-xs text-muted-foreground hover:text-primary ml-2">Restaurar</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── SUGERENCIAS TAB ── */}
      {tab === "sugerencias" && (
        <div className="pb-8">
          {/* Priority actions — what to do RIGHT NOW */}
          {priorityActions.length > 0 && (
            <div className="px-4 mb-5">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Star size={11} className="text-amber-400" />Prioridades de hoy
                </h2>
              </div>
              <div className="space-y-2">
                {priorityActions.slice(0, 5).map((action) => (
                  <a key={action.id} href={action.actionHref} className="flex items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3 hover:border-primary/20 transition-all active:scale-[0.98]">
                    <span className="text-lg flex-shrink-0">{action.icon}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold leading-tight">{action.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{action.detail}</p>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className={cn("text-[10px] font-bold", getUrgencyColor(action.urgencyScore))}>
                        {getUrgencyLabel(action.urgencyScore)}
                      </p>
                      <ArrowRight size={12} className="text-muted-foreground mt-0.5 ml-auto" />
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Auto-generated task suggestions */}
          <div className="px-4 mb-4">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                <Lightbulb size={11} className="text-primary" />Tareas sugeridas
                {newSuggestions.length > 0 && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">{newSuggestions.length} nuevas</span>
                )}
              </h2>
            </div>

            {suggestions.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-center">
                <Lightbulb size={40} className="text-muted-foreground/20 mb-3" />
                <p className="text-sm font-semibold text-muted-foreground">Todo en orden</p>
                <p className="text-xs text-muted-foreground/60 mt-1">No hay sugerencias activas. Las reglas monitorean tu negocio en tiempo real.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {suggestions.map((s) => (
                  <SuggestionCard key={s.id} suggestion={s} onCreateTask={() => handleCreateFromSuggestion(s)} />
                ))}
              </div>
            )}
          </div>

          {/* Quick links */}
          <div className="px-4 mb-4">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Herramientas</h2>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a href="/playbook" className="flex items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3 hover:border-primary/20 transition-all">
                <BookOpen size={18} className="text-primary flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Playbook</p>
                  <p className="text-[10px] text-muted-foreground">SOPs y procesos</p>
                </div>
              </a>
              <a href="/timeline" className="flex items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3 hover:border-primary/20 transition-all">
                <Clock size={18} className="text-primary flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Timeline</p>
                  <p className="text-[10px] text-muted-foreground">Actividad 30d</p>
                </div>
              </a>
            </div>
          </div>

          {/* Rules engine explanation */}
          <div className="px-4">
            <button
              onClick={() => setShowRules(!showRules)}
              className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 w-full"
            >
              <Zap size={12} />Motor de reglas ({Object.keys(RULE_DESCRIPTIONS).length} reglas activas)
              <ChevronRight size={12} className={cn("ml-auto transition-transform", showRules && "rotate-90")} />
            </button>
            {showRules && (
              <div className="space-y-1.5">
                {Object.entries(RULE_DESCRIPTIONS).map(([key, rule]) => (
                  <div key={key} className="flex items-start gap-2.5 bg-secondary/40 border border-border rounded-xl px-3 py-2.5">
                    <span className="text-base flex-shrink-0">{rule.icon}</span>
                    <div>
                      <p className="text-xs font-semibold">{rule.label}</p>
                      <p className="text-[10px] text-muted-foreground">{rule.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Task modal */}
      {taskDraft && (
        <TaskModal
          onClose={() => setTaskDraft(null)}
          prefill={taskDraft as Partial<Task>}
        />
      )}
    </div>
  );
}

// ── Alert Card ────────────────────────────────────────────────
function AlertCard({ alert, onDismiss, onCreateTask, onAddToCalendar, calSynced, calendarConnected }: {
  alert: GeneratedAlert;
  onDismiss: () => void;
  onCreateTask: () => void;
  onAddToCalendar?: () => void;
  calSynced?: boolean;
  calendarConnected?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [calLoading, setCalLoading] = useState(false);

  async function handleCal() {
    if (!onAddToCalendar || calLoading) return;
    setCalLoading(true);
    await onAddToCalendar();
    setCalLoading(false);
  }

  return (
    <div className={cn("rounded-2xl border p-4 transition-all", PRIORITY_BORDER[alert.priority])}>
      <div className="flex items-start gap-3">
        <span className="text-lg flex-shrink-0 mt-0.5">{TYPE_ICONS[alert.type]}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold leading-tight">{alert.title}</p>
            <button onClick={onDismiss} className="p-0.5 text-muted-foreground/40 hover:text-muted-foreground flex-shrink-0"><X size={14} /></button>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{alert.description}</p>
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", PRIORITY_COLORS[alert.priority])}>{PRIORITY_LABELS[alert.priority]}</span>
            {calSynced && (
              <span className="text-xs px-2 py-0.5 rounded-full border border-blue-500/20 bg-blue-500/10 text-blue-400 flex items-center gap-1"><CheckCircle2 size={9} />Agendado</span>
            )}
            {alert.whatsappReady && (
              <span className="text-xs px-2 py-0.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-400 flex items-center gap-1"><MessageSquare size={9} />WA</span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            <button onClick={() => setExpanded(!expanded)} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
              <Zap size={11} />{expanded ? "Ocultar" : "Acción"}
            </button>
            <span className="text-muted-foreground/30">·</span>
            <button onClick={onCreateTask} className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-medium transition-colors">
              <Plus size={11} />Tarea
            </button>
            {onAddToCalendar && !calSynced && (
              <>
                <span className="text-muted-foreground/30">·</span>
                <button
                  onClick={handleCal}
                  disabled={calLoading}
                  className={cn(
                    "flex items-center gap-1 text-xs font-medium transition-colors",
                    calendarConnected
                      ? "text-blue-400 hover:text-blue-300"
                      : "text-muted-foreground/50"
                  )}
                >
                  <Calendar size={11} />
                  {calLoading ? "Agendando..." : calendarConnected ? "Agendar" : "Calendar (no conectado)"}
                </button>
              </>
            )}
          </div>
          {expanded && (
            <div className="mt-2 bg-primary/5 border border-primary/15 rounded-xl px-3 py-2.5">
              <p className="text-xs text-primary/90 font-medium mb-0.5 flex items-center gap-1"><Zap size={10} />Acción sugerida</p>
              <p className="text-xs text-foreground">{alert.suggestedAction}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Integration Card ──────────────────────────────────────────
function IntegrationCard({ icon, title, description, status, readyCount, link }: {
  icon: React.ReactNode; title: string; description: string;
  status: "active" | "pending" | "coming"; readyCount: number; link?: string;
}) {
  const isClickable = link && (status === "active" || status === "pending");
  const inner = (
    <div className={cn(
      "flex items-center gap-3 bg-card border rounded-xl px-4 py-3 transition-all",
      status === "active" && link ? "border-emerald-500/20 hover:border-emerald-500/40 cursor-pointer" :
      status === "pending" && link ? "border-amber-500/20 hover:border-amber-500/40 cursor-pointer" :
      "border-border"
    )}>
      <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center flex-shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">{title}</p>
          <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium",
            status === "active" ? "bg-emerald-500/10 text-emerald-400" :
            status === "pending" ? "bg-amber-500/10 text-amber-400" :
            "bg-slate-500/10 text-slate-400"
          )}>
            {status === "active" ? "Activo" : status === "pending" ? "Pendiente" : "Próximamente"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground truncate">{description}</p>
      </div>
      {isClickable ? (
        <ChevronRight size={14} className="text-muted-foreground flex-shrink-0" />
      ) : readyCount > 0 ? (
        <div className="flex-shrink-0 text-right">
          <p className="text-xs font-bold text-primary">{readyCount}</p>
          <p className="text-xs text-muted-foreground">listas</p>
        </div>
      ) : null}
    </div>
  );
  if (isClickable) return <a href={link}>{inner}</a>;
  return inner;
}

// ── Mini KPI ──────────────────────────────────────────────────
function MiniKpi({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-card border border-border rounded-xl px-3 py-3 text-center">
      <p className={cn("text-2xl font-bold", color)}>{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
    </div>
  );
}

// ── Tab Button ────────────────────────────────────────────────
function TabBtn({ active, onClick, icon, label, badge }: {
  active: boolean; onClick: () => void; icon: React.ReactNode; label: string; badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex-1 flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-medium transition-all",
        active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
      )}
    >
      {icon}{label}
      {badge !== undefined && badge > 0 && (
        <span className={cn(
          "text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0",
          active ? "bg-primary/15 text-primary" : "bg-border text-muted-foreground"
        )}>
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </button>
  );
}

// ── Suggestion Card ───────────────────────────────────────────
const SUGGESTION_PRIORITY_COLORS: Record<string, string> = {
  critica:    "border-red-500/30 bg-red-500/3",
  urgente:    "border-amber-500/25",
  importante: "border-blue-500/20",
  normal:     "border-border",
};
const SUGGESTION_PRIORITY_BADGE: Record<string, string> = {
  critica:    "bg-red-500/10 text-red-400 border-red-500/20",
  urgente:    "bg-amber-500/10 text-amber-400 border-amber-500/20",
  importante: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  normal:     "bg-slate-500/10 text-slate-400 border-slate-500/20",
};
const PRIORITY_DISPLAY: Record<string, string> = {
  critica: "Crítica", urgente: "Urgente", importante: "Importante", normal: "Normal",
};

function SuggestionCard({ suggestion: s, onCreateTask }: {
  suggestion: AutoTaskSuggestion; onCreateTask: () => void;
}) {
  const ruleInfo = RULE_DESCRIPTIONS[s.ruleType];
  return (
    <div className={cn("rounded-2xl border p-4 transition-all", SUGGESTION_PRIORITY_COLORS[s.priority], s.alreadyExists && "opacity-60")}>
      <div className="flex items-start gap-3">
        <span className="text-lg flex-shrink-0 mt-0.5">{ruleInfo?.icon ?? "💡"}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            <p className="text-sm font-semibold leading-tight flex-1">{s.title}</p>
            {s.alreadyExists && (
              <span className="text-[9px] px-1.5 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full font-medium flex-shrink-0">Creada</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">{s.description}</p>
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full border font-medium", SUGGESTION_PRIORITY_BADGE[s.priority])}>
              {PRIORITY_DISPLAY[s.priority]}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary border border-border text-muted-foreground">
              {TASK_CATEGORY_ICONS[s.category as keyof typeof TASK_CATEGORY_ICONS] ?? "📋"} {s.category}
            </span>
            <span className="text-[10px] text-muted-foreground">· {s.estimatedMinutes}min</span>
          </div>
          {!s.alreadyExists && (
            <button
              onClick={onCreateTask}
              className="mt-2.5 flex items-center gap-1 text-xs text-primary font-semibold hover:text-primary/80 transition-colors"
            >
              <Plus size={11} />Crear tarea
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
