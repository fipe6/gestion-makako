import { useState, useMemo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  getRoadmap, addRoadmapItem, updateRoadmapItem, deleteRoadmapItem,
  ROADMAP_HORIZON_LABELS, ROADMAP_CATEGORY_LABELS, ROADMAP_STATUS_LABELS, ROADMAP_STATUS_COLORS,
  type RoadmapItem, type RoadmapHorizon, type RoadmapCategory, type RoadmapStatus,
} from "@/lib/feedbackStore";
import { Map, Plus, X, Trash2, CheckCircle2, Clock, Zap, Link, Brain, LayoutGrid, ChevronDown, ChevronUp } from "lucide-react";

const HORIZON_COLORS: Record<RoadmapHorizon, string> = {
  corto: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  mediano: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  largo: "text-blue-400 bg-blue-500/10 border-blue-500/20",
};

const HORIZON_DOT: Record<RoadmapHorizon, string> = {
  corto: "bg-emerald-400",
  mediano: "bg-amber-400",
  largo: "bg-blue-400",
};

const CATEGORY_ICONS: Record<RoadmapCategory, React.ReactNode> = {
  funcional: <LayoutGrid size={12} />,
  ux: <Zap size={12} />,
  ia: <Brain size={12} />,
  automatizacion: <Clock size={12} />,
  integracion: <Link size={12} />,
};

interface FormState {
  horizon: RoadmapHorizon;
  category: RoadmapCategory;
  title: string;
  description: string;
  status: RoadmapStatus;
  priority: number;
}

const EMPTY_FORM: FormState = {
  horizon: "corto",
  category: "funcional",
  title: "",
  description: "",
  status: "idea",
  priority: 5,
};

export default function Roadmap() {
  usePageTracking("roadmap", "Roadmap");
  const [items, setItems] = useState<RoadmapItem[]>(() => getRoadmap());
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [filterHorizon, setFilterHorizon] = useState<RoadmapHorizon | "todos">("todos");
  const [expanded, setExpanded] = useState<string | null>(null);

  function refresh() { setItems(getRoadmap()); }

  const horizons: RoadmapHorizon[] = ["corto", "mediano", "largo"];

  const grouped = useMemo(() => {
    const filtered = filterHorizon === "todos" ? items : items.filter((i) => i.horizon === filterHorizon);
    return horizons.reduce((acc, h) => {
      acc[h] = filtered.filter((i) => i.horizon === h).sort((a, b) => a.priority - b.priority);
      return acc;
    }, {} as Record<RoadmapHorizon, RoadmapItem[]>);
  }, [items, filterHorizon]);

  const stats = useMemo(() => ({
    total: items.length,
    completado: items.filter((i) => i.status === "completado").length,
    en_progreso: items.filter((i) => i.status === "en_progreso").length,
    planeado: items.filter((i) => i.status === "planeado").length,
  }), [items]);

  function handleSave() {
    if (!form.title.trim()) { toast.error("El título es obligatorio"); return; }
    addRoadmapItem({ ...form, title: form.title.trim(), description: form.description.trim() });
    refresh();
    setForm(EMPTY_FORM);
    setShowForm(false);
    toast.success("Item agregado al roadmap");
  }

  function handleStatusCycle(item: RoadmapItem) {
    const cycle: RoadmapStatus[] = ["idea", "planeado", "en_progreso", "completado"];
    const next = cycle[(cycle.indexOf(item.status) + 1) % cycle.length];
    updateRoadmapItem(item.id, { status: next });
    refresh();
    if (next === "completado") toast.success(`"${item.title}" marcado como completado`);
  }

  async function handleDelete(id: string, title: string) {
    const ok = await confirmDialog({ message: `"${title}" será eliminado del roadmap.`, variant: "danger" });
    if (!ok) return;
    deleteRoadmapItem(id);
    refresh();
    toast.success("Item eliminado del roadmap");
  }

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Map size={20} className="text-primary" />Roadmap
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Estrategia de producto a futuro</p>
          </div>
          <button
            onClick={() => { setForm(EMPTY_FORM); setShowForm(true); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl active:scale-95 transition-all"
          >
            <Plus size={13} />Idea
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          <div className="bg-secondary rounded-xl px-2 py-2 text-center">
            <p className="text-lg font-bold">{stats.total}</p>
            <p className="text-[9px] text-muted-foreground">Total</p>
          </div>
          <div className="bg-secondary rounded-xl px-2 py-2 text-center">
            <p className="text-lg font-bold text-amber-400">{stats.en_progreso}</p>
            <p className="text-[9px] text-muted-foreground">En curso</p>
          </div>
          <div className="bg-secondary rounded-xl px-2 py-2 text-center">
            <p className="text-lg font-bold text-blue-400">{stats.planeado}</p>
            <p className="text-[9px] text-muted-foreground">Planeado</p>
          </div>
          <div className="bg-secondary rounded-xl px-2 py-2 text-center">
            <p className="text-lg font-bold text-emerald-400">{stats.completado}</p>
            <p className="text-[9px] text-muted-foreground">Listo</p>
          </div>
        </div>

        {/* Horizon filter */}
        <div className="flex bg-secondary rounded-xl p-1 gap-1">
          <button onClick={() => setFilterHorizon("todos")}
            className={cn("flex-1 py-1.5 rounded-lg text-xs font-medium transition-all", filterHorizon === "todos" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
            Todos
          </button>
          {horizons.map((h) => (
            <button key={h} onClick={() => setFilterHorizon(h)}
              className={cn("flex-1 py-1.5 rounded-lg text-xs font-medium transition-all", filterHorizon === h ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
              {h === "corto" ? "Corto" : h === "mediano" ? "Mediano" : "Largo"}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-2 space-y-5">
        {horizons.map((h) => {
          const hItems = grouped[h];
          if (filterHorizon !== "todos" && filterHorizon !== h) return null;
          return (
            <div key={h}>
              {/* Horizon header */}
              <div className="flex items-center gap-2 mb-2">
                <div className={cn("w-2 h-2 rounded-full", HORIZON_DOT[h])} />
                <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{ROADMAP_HORIZON_LABELS[h]}</h2>
                <span className="text-[10px] text-muted-foreground/60">({hItems.length})</span>
              </div>

              {hItems.length === 0 ? (
                <p className="text-xs text-muted-foreground/50 pl-4">Sin items en este horizonte</p>
              ) : (
                <div className="space-y-2">
                  {hItems.map((item) => (
                    <div key={item.id} className={cn(
                      "bg-card border rounded-2xl overflow-hidden transition-all",
                      item.status === "completado" ? "border-emerald-500/20 opacity-70" : "border-border"
                    )}>
                      <button
                        onClick={() => setExpanded((e) => e === item.id ? null : item.id)}
                        className="w-full px-4 py-3 flex items-start gap-3 hover:bg-secondary/30 transition-colors text-left"
                      >
                        {/* Category icon */}
                        <div className="mt-0.5 flex-shrink-0 text-muted-foreground">
                          {CATEGORY_ICONS[item.category]}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate">{item.title}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-muted-foreground">{ROADMAP_CATEGORY_LABELS[item.category]}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={cn("text-[10px] px-1.5 py-0.5 rounded-md font-medium", ROADMAP_STATUS_COLORS[item.status])}>
                            {ROADMAP_STATUS_LABELS[item.status]}
                          </span>
                          {expanded === item.id ? <ChevronUp size={12} className="text-muted-foreground" /> : <ChevronDown size={12} className="text-muted-foreground" />}
                        </div>
                      </button>

                      {expanded === item.id && (
                        <div className="px-4 pb-4 border-t border-border/50 pt-3">
                          {item.description && <p className="text-xs text-muted-foreground leading-relaxed mb-3">{item.description}</p>}

                          <div className="flex gap-2">
                            <button
                              onClick={() => handleStatusCycle(item)}
                              className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-primary/10 border border-primary/20 text-primary rounded-lg active:scale-95 transition-all font-medium"
                            >
                              {item.status === "completado" ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                              {item.status === "completado" ? "Reabrir" : "Avanzar estado"}
                            </button>
                            <button
                              onClick={() => handleDelete(item.id, item.title)}
                              className="flex items-center gap-1 text-xs px-2 py-1.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg active:scale-95 transition-all"
                            >
                              <Trash2 size={10} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-card border-t border-border rounded-t-3xl p-5 pb-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Nueva idea de roadmap</h3>
              <button onClick={() => setShowForm(false)} className="p-1.5 rounded-lg hover:bg-secondary"><X size={16} /></button>
            </div>

            {/* Horizon */}
            <div>
              <p className="text-xs text-muted-foreground font-medium mb-2">Horizonte</p>
              <div className="flex gap-2">
                {horizons.map((h) => (
                  <button key={h} onClick={() => setForm((f) => ({ ...f, horizon: h }))}
                    className={cn("flex-1 py-2 rounded-xl border text-xs font-medium transition-all",
                      form.horizon === h ? HORIZON_COLORS[h] : "bg-secondary border-border text-muted-foreground"
                    )}>
                    {h === "corto" ? "Corto" : h === "mediano" ? "Mediano" : "Largo"}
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
                placeholder="Qué querés construir o mejorar..."
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
              />
            </div>

            {/* Description */}
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Descripción</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Por qué es importante, qué problema resuelve..."
                rows={2}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground resize-none"
              />
            </div>

            {/* Category + Status */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Categoría</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as RoadmapCategory }))}
                  className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground"
                >
                  {(Object.keys(ROADMAP_CATEGORY_LABELS) as RoadmapCategory[]).map((c) => (
                    <option key={c} value={c}>{ROADMAP_CATEGORY_LABELS[c]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Estado</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as RoadmapStatus }))}
                  className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground"
                >
                  {(Object.keys(ROADMAP_STATUS_LABELS) as RoadmapStatus[]).map((s) => (
                    <option key={s} value={s}>{ROADMAP_STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={handleSave}
              className="w-full py-3 bg-primary text-primary-foreground text-sm font-bold rounded-xl active:scale-[0.98] transition-all"
            >
              Agregar al roadmap
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
