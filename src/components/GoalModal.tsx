import { useState } from "react";
import { X, Target, Zap } from "lucide-react";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { cn, getCurrentDate } from "@/lib/utils";
import type {
  Goal, GoalCategory, GoalPriority,
} from "@/lib/types";
import {
  GOAL_CATEGORY_LABELS, GOAL_CATEGORY_ICONS,
  GOAL_PRIORITY_LABELS,
} from "@/lib/types";

interface Props {
  onClose: () => void;
  editGoal?: Goal;
}

const CATEGORIES = (Object.keys(GOAL_CATEGORY_LABELS) as GoalCategory[]);
const PRIORITIES = (Object.keys(GOAL_PRIORITY_LABELS) as GoalPriority[]);

const PRIORITY_STYLES: Record<GoalPriority, string> = {
  alta: "border-red-500 bg-red-500/10 text-red-400",
  media: "border-amber-500 bg-amber-500/10 text-amber-400",
  baja: "border-slate-500 bg-slate-500/10 text-slate-400",
};

export default function GoalModal({ onClose, editGoal }: Props) {
  const { addGoal, updateGoal, sales } = useStore();

  const [title, setTitle] = useState(editGoal?.title ?? "");
  const [category, setCategory] = useState<GoalCategory>(editGoal?.category ?? "ventas");
  const [targetValue, setTargetValue] = useState(editGoal?.targetValue ? String(editGoal.targetValue) : "");
  const [currentValue, setCurrentValue] = useState(editGoal?.currentValue ? String(editGoal.currentValue) : "0");
  const [unit, setUnit] = useState(editGoal?.unit ?? "");
  const [deadline, setDeadline] = useState(editGoal?.deadline ?? "");
  const [priority, setPriority] = useState<GoalPriority>(editGoal?.priority ?? "media");
  const [autoTrack, setAutoTrack] = useState(editGoal?.autoTrack ?? false);
  const [notes, setNotes] = useState(editGoal?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const canAutoTrack = category === "ventas" || category === "inventario";

  // Auto-compute current value preview for ventas autoTrack
  const autoTrackPreview = (() => {
    if (!autoTrack || !canAutoTrack) return null;
    if (category === "ventas") {
      const from = editGoal?.createdAt ? new Date(editGoal.createdAt) : new Date(getCurrentDate());
      const revenue = sales
        .filter((s) => new Date(s.date + "T12:00:00") >= from)
        .reduce((sum, s) => sum + s.totalRevenue, 0);
      return revenue;
    }
    return null;
  })();

  const UNIT_SUGGESTIONS: Record<GoalCategory, string[]> = {
    ventas: ["$", "ventas", "clientes"],
    contenido: ["posts", "reels", "seguidores", "views"],
    inventario: ["unidades", "productos", "pedidos"],
    disciplina: ["días", "semanas", "horas"],
    salud: ["kg", "sesiones", "km", "calorías"],
    universidad: ["materias", "puntos", "%"],
    mma: ["entrenamientos", "sparrings", "semanas", "kg"],
  };

  async function handleSave() {
    if (!title.trim()) { setError("El título es obligatorio"); return; }
    if (!targetValue || Number(targetValue) <= 0) { setError("El valor objetivo debe ser mayor a 0"); return; }

    setSaving(true);
    const data: Omit<Goal, "id" | "createdAt" | "updatedAt"> = {
      title: title.trim(),
      category,
      targetValue: Number(targetValue),
      currentValue: autoTrack && autoTrackPreview !== null ? autoTrackPreview : Number(currentValue),
      unit: unit.trim(),
      deadline,
      priority,
      status: "pendiente",
      autoTrack: canAutoTrack ? autoTrack : false,
      notes: notes.trim(),
    };

    if (editGoal) {
      await updateGoal(editGoal.id, data);
      toast.success("Meta actualizada");
    } else {
      await addGoal(data);
      toast.success(`Meta "${title.trim()}" creada`);
    }
    setSaving(false);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-lg bg-card rounded-t-2xl shadow-2xl"
        style={{ maxHeight: "92dvh", overflowY: "auto" }}
      >
        {/* Header */}
        <div className="sticky top-0 bg-card flex items-center justify-between px-5 pt-5 pb-4 border-b border-border z-10">
          <div className="flex items-center gap-2">
            <Target size={18} className="text-primary" />
            <h2 className="text-lg font-semibold">{editGoal ? "Editar meta" : "Nueva meta"}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 pb-8">
          {/* Title */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Título *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => { setTitle(e.target.value); setError(""); }}
              placeholder="ej. Facturar $500.000 este mes"
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Category */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-2 block">Categoría</label>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => { setCategory(cat); setAutoTrack(false); }}
                  className={cn(
                    "flex flex-col items-center gap-0.5 py-2 rounded-xl border text-xs font-medium transition-all",
                    category === cat
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-secondary/50 text-muted-foreground"
                  )}
                >
                  <span className="text-base leading-none">{GOAL_CATEGORY_ICONS[cat]}</span>
                  <span className="text-[9px]">{GOAL_CATEGORY_LABELS[cat]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Target + Unit */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Valor objetivo *</label>
              <input
                type="number"
                min="0"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder="ej. 500000"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Unidad</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder={UNIT_SUGGESTIONS[category][0]}
                list="unit-suggestions"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <datalist id="unit-suggestions">
                {UNIT_SUGGESTIONS[category].map((u) => <option key={u} value={u} />)}
              </datalist>
            </div>
          </div>

          {/* Auto-track toggle */}
          {canAutoTrack && (
            <div className={cn(
              "flex items-center justify-between p-3 rounded-xl border transition-colors",
              autoTrack ? "border-primary/30 bg-primary/5" : "border-border bg-secondary/30"
            )}>
              <div className="flex items-center gap-2">
                <Zap size={14} className={autoTrack ? "text-primary" : "text-muted-foreground"} />
                <div>
                  <p className="text-xs font-medium">Seguimiento automático</p>
                  <p className="text-xs text-muted-foreground">
                    {category === "ventas" ? "Usa datos reales de ventas desde Supabase" : "Usa datos de inventario"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAutoTrack(!autoTrack)}
                className={cn(
                  "w-10 h-5 rounded-full transition-colors flex-shrink-0",
                  autoTrack ? "bg-primary" : "bg-border"
                )}
              >
                <div className={cn(
                  "w-4 h-4 rounded-full bg-white mx-0.5 transition-transform",
                  autoTrack ? "translate-x-5" : "translate-x-0"
                )} />
              </button>
            </div>
          )}

          {/* Auto-track preview */}
          {autoTrack && autoTrackPreview !== null && (
            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2.5">
              <Zap size={13} className="text-emerald-400 flex-shrink-0" />
              <p className="text-xs text-emerald-400">
                Progreso actual detectado: <span className="font-bold">${autoTrackPreview.toLocaleString()}</span>
              </p>
            </div>
          )}

          {/* Manual current value */}
          {!autoTrack && (
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Progreso actual</label>
              <input
                type="number"
                min="0"
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          )}

          {/* Deadline + Priority */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Fecha límite</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Prioridad</label>
              <div className="flex flex-col gap-1.5">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={cn(
                      "w-full py-1.5 rounded-lg border text-xs font-medium transition-all",
                      priority === p ? PRIORITY_STYLES[p] : "border-border bg-secondary/50 text-muted-foreground"
                    )}
                  >
                    {GOAL_PRIORITY_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Notas</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexto, estrategia, recordatorios..."
              rows={2}
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {error && (
            <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{error}</p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              className="py-3 rounded-xl bg-secondary border border-border text-sm font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
            >
              {saving ? "Guardando..." : editGoal ? "Guardar cambios" : "Crear meta"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
