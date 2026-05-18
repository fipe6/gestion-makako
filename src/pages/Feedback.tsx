import { useState, useMemo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  getFeedback, addFeedback, updateFeedback, deleteFeedback,
  FEEDBACK_TYPE_LABELS, FEEDBACK_TYPE_COLORS, FEEDBACK_STATUS_LABELS,
  FEEDBACK_PRIORITY_LABELS,
  type FeedbackItem, type FeedbackType, type FeedbackStatus, type FeedbackPriority,
} from "@/lib/feedbackStore";
import {
  MessageSquarePlus, Flame, Zap, BookOpen, Clock, CheckCircle2,
  Trash2, ChevronDown, ChevronUp, Plus, X, Filter,
} from "lucide-react";

const TYPE_ICONS: Record<FeedbackType, React.ReactNode> = {
  problema: <Flame size={13} className="text-red-400" />,
  mejora: <Zap size={13} className="text-emerald-400" />,
  aprendizaje: <BookOpen size={13} className="text-blue-400" />,
  proceso_lento: <Clock size={13} className="text-amber-400" />,
};

const MODULES = [
  "General", "Inicio", "Ventas", "Productos", "Inventario", "Metas",
  "Tareas", "Clientes", "Financiero", "Centro / Alertas", "IA / Asistente", "Otro",
];

type FilterType = FeedbackType | "todos";
type FilterStatus = FeedbackStatus | "todos";

interface FormState {
  type: FeedbackType;
  title: string;
  description: string;
  module: string;
  priority: FeedbackPriority;
}

const EMPTY_FORM: FormState = {
  type: "mejora",
  title: "",
  description: "",
  module: "General",
  priority: "media",
};

export default function Feedback() {
  usePageTracking("feedback", "Feedback Operativo");
  const [items, setItems] = useState<FeedbackItem[]>(() => getFeedback());
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [filterType, setFilterType] = useState<FilterType>("todos");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("todos");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function refresh() { setItems(getFeedback()); }

  const filtered = useMemo(() => items.filter((f) => {
    const matchType = filterType === "todos" || f.type === filterType;
    const matchStatus = filterStatus === "todos" || f.status === filterStatus;
    return matchType && matchStatus;
  }), [items, filterType, filterStatus]);

  const stats = useMemo(() => ({
    total: items.length,
    problemas: items.filter((f) => f.type === "problema").length,
    mejoras: items.filter((f) => f.type === "mejora").length,
    implementados: items.filter((f) => f.status === "implementado").length,
    pendientes: items.filter((f) => f.status === "pendiente").length,
  }), [items]);

  async function handleSave() {
    if (!form.title.trim()) { toast.error("El título es obligatorio"); return; }
    setSaving(true);
    addFeedback({
      type: form.type,
      title: form.title.trim(),
      description: form.description.trim(),
      module: form.module,
      priority: form.priority,
      status: "pendiente",
    });
    refresh();
    setForm(EMPTY_FORM);
    setShowForm(false);
    setSaving(false);
    toast.success(`${FEEDBACK_TYPE_LABELS[form.type]} registrada`);
  }

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Este feedback será eliminado permanentemente.", variant: "danger" });
    if (!ok) return;
    deleteFeedback(id);
    refresh();
    toast.success("Feedback eliminado");
  }

  function handleStatusChange(id: string, status: FeedbackStatus) {
    updateFeedback(id, { status });
    refresh();
    if (status === "implementado") toast.success("¡Mejora implementada!");
  }

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <MessageSquarePlus size={20} className="text-primary" />Feedback Operativo
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Problemas · Mejoras · Aprendizajes</p>
          </div>
          <button
            onClick={() => { setShowForm(true); setForm(EMPTY_FORM); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl active:scale-95 transition-all"
          >
            <Plus size={13} />Nuevo
          </button>
        </div>

        {/* Stats strip */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          {[
            { label: "Total", value: stats.total, color: "text-foreground" },
            { label: "Problemas", value: stats.problemas, color: "text-red-400" },
            { label: "Mejoras", value: stats.mejoras, color: "text-emerald-400" },
            { label: "Implementados", value: stats.implementados, color: "text-blue-400" },
          ].map((s) => (
            <div key={s.label} className="bg-secondary rounded-xl px-2 py-2 text-center">
              <p className={cn("text-lg font-bold", s.color)}>{s.value}</p>
              <p className="text-[9px] text-muted-foreground leading-tight">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as FilterType)}
            className="text-xs bg-secondary border border-border rounded-lg px-2 py-1.5 text-foreground flex-shrink-0"
          >
            <option value="todos">Todos los tipos</option>
            {(Object.keys(FEEDBACK_TYPE_LABELS) as FeedbackType[]).map((t) => (
              <option key={t} value={t}>{FEEDBACK_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}
            className="text-xs bg-secondary border border-border rounded-lg px-2 py-1.5 text-foreground flex-shrink-0"
          >
            <option value="todos">Todos los estados</option>
            {(Object.keys(FEEDBACK_STATUS_LABELS) as FeedbackStatus[]).map((s) => (
              <option key={s} value={s}>{FEEDBACK_STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="px-4 pt-2 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center bg-card border border-border rounded-2xl">
            <MessageSquarePlus size={36} className="text-muted-foreground/30 mb-3" />
            <p className="text-sm font-medium text-muted-foreground">Sin feedback registrado</p>
            <p className="text-xs text-muted-foreground/60 mt-1 mb-4">Registrá problemas, mejoras y aprendizajes operativos</p>
            <button onClick={() => setShowForm(true)} className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl">
              Registrar primer feedback
            </button>
          </div>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className={cn(
              "bg-card border rounded-2xl overflow-hidden transition-all",
              item.status === "implementado" ? "border-emerald-500/20 opacity-70" : "border-border"
            )}>
              <button
                onClick={() => setExpanded((e) => e === item.id ? null : item.id)}
                className="w-full px-4 py-3 flex items-start gap-3 hover:bg-secondary/30 transition-colors text-left"
              >
                <div className="mt-0.5 flex-shrink-0">{TYPE_ICONS[item.type]}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded-md border font-medium", FEEDBACK_TYPE_COLORS[item.type])}>
                      {FEEDBACK_TYPE_LABELS[item.type]}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{item.module}</span>
                  </div>
                  <p className="text-xs font-semibold truncate">{item.title}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded-md font-medium",
                    item.status === "implementado" ? "bg-emerald-500/10 text-emerald-400" :
                    item.status === "en_revision" ? "bg-amber-500/10 text-amber-400" :
                    item.status === "descartado" ? "bg-slate-500/10 text-slate-400" :
                    "bg-secondary text-muted-foreground"
                  )}>
                    {FEEDBACK_STATUS_LABELS[item.status]}
                  </span>
                  {expanded === item.id ? <ChevronUp size={12} className="text-muted-foreground" /> : <ChevronDown size={12} className="text-muted-foreground" />}
                </div>
              </button>

              {expanded === item.id && (
                <div className="px-4 pb-4 border-t border-border/50 pt-3">
                  {item.description && <p className="text-xs text-muted-foreground leading-relaxed mb-3">{item.description}</p>}

                  <div className="flex items-center gap-2 mb-3 text-[10px] text-muted-foreground">
                    <span>Prioridad: <span className="font-semibold text-foreground">{FEEDBACK_PRIORITY_LABELS[item.priority]}</span></span>
                    <span>·</span>
                    <span>{new Date(item.createdAt).toLocaleDateString("es-AR")}</span>
                  </div>

                  <div className="flex gap-2 flex-wrap">
                    {(["pendiente", "en_revision", "implementado", "descartado"] as FeedbackStatus[]).map((s) => (
                      <button
                        key={s}
                        onClick={() => handleStatusChange(item.id, s)}
                        disabled={item.status === s}
                        className={cn(
                          "text-[10px] px-2 py-1 rounded-lg border font-medium transition-all active:scale-95",
                          item.status === s
                            ? "bg-primary/10 border-primary/30 text-primary"
                            : "bg-secondary border-border text-muted-foreground"
                        )}
                      >
                        {FEEDBACK_STATUS_LABELS[s]}
                      </button>
                    ))}
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="ml-auto flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 active:scale-95 transition-all"
                    >
                      <Trash2 size={10} />Eliminar
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-card border-t border-border rounded-t-3xl p-5 pb-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Nuevo feedback</h3>
              <button onClick={() => setShowForm(false)} className="p-1.5 rounded-lg hover:bg-secondary"><X size={16} /></button>
            </div>

            {/* Type */}
            <div>
              <p className="text-xs text-muted-foreground font-medium mb-2">Tipo</p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(FEEDBACK_TYPE_LABELS) as FeedbackType[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setForm((f) => ({ ...f, type: t }))}
                    className={cn(
                      "flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-all",
                      form.type === t ? "bg-primary/10 border-primary/30 text-primary" : "bg-secondary border-border text-muted-foreground"
                    )}
                  >
                    {TYPE_ICONS[t]}{FEEDBACK_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Título *</label>
              <input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Describe brevemente el problema o mejora..."
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
              />
            </div>

            {/* Description */}
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Descripción</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Contexto, pasos para reproducir, impacto estimado..."
                rows={3}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground resize-none"
              />
            </div>

            {/* Module + Priority */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Módulo</label>
                <select
                  value={form.module}
                  onChange={(e) => setForm((f) => ({ ...f, module: e.target.value }))}
                  className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground"
                >
                  {MODULES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Prioridad</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as FeedbackPriority }))}
                  className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground"
                >
                  {(Object.keys(FEEDBACK_PRIORITY_LABELS) as FeedbackPriority[]).map((p) => (
                    <option key={p} value={p}>{FEEDBACK_PRIORITY_LABELS[p]}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full py-3 bg-primary text-primary-foreground text-sm font-bold rounded-xl active:scale-[0.98] transition-all"
            >
              {saving ? "Guardando..." : "Guardar feedback"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
