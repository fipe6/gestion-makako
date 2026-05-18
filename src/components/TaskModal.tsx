import { useState } from "react";
import { X, CheckSquare, Calendar, Clock, Zap, CheckCircle2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { cn, getCurrentDate } from "@/lib/utils";
import type { Task, TaskPriority, TaskCategory, TaskOrigin } from "@/lib/types";
import {
  TASK_PRIORITY_LABELS, TASK_CATEGORY_LABELS, TASK_CATEGORY_ICONS,
} from "@/lib/types";
import { useCalendar } from "@/lib/useCalendar";

interface Props {
  onClose: () => void;
  editTask?: Task;
  prefill?: Partial<Task>;
}

const PRIORITIES = (Object.keys(TASK_PRIORITY_LABELS) as TaskPriority[]);
const CATEGORIES = (Object.keys(TASK_CATEGORY_LABELS) as TaskCategory[]);

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  normal: "border-slate-500 bg-slate-500/10 text-slate-300",
  importante: "border-blue-500 bg-blue-500/10 text-blue-400",
  urgente: "border-amber-500 bg-amber-500/10 text-amber-400",
  critica: "border-red-500 bg-red-500/10 text-red-400",
};

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180];

export default function TaskModal({ onClose, editTask, prefill }: Props) {
  const { addTask, updateTask } = useStore();
  const cal = useCalendar();

  const init = editTask ?? prefill;
  const [title, setTitle] = useState(init?.title ?? "");
  const [description, setDescription] = useState(init?.description ?? "");
  const [priority, setPriority] = useState<TaskPriority>(init?.priority ?? "normal");
  const [category, setCategory] = useState<TaskCategory>(init?.category ?? "operaciones");
  const [date, setDate] = useState(init?.date ?? getCurrentDate());
  const [time, setTime] = useState(init?.time ?? "");
  const [estimatedMinutes, setEstimatedMinutes] = useState(init?.estimatedMinutes ?? 30);
  const [notes, setNotes] = useState(init?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isFromAlert = !editTask && !!prefill?.sourceAlertId;

  async function handleSave() {
    if (!title.trim()) { setError("El título es obligatorio"); return; }
    setSaving(true);

    const data: Omit<Task, "id" | "createdAt" | "updatedAt"> = {
      title: title.trim(),
      description: description.trim(),
      priority,
      category,
      date,
      time,
      estimatedMinutes,
      status: editTask?.status ?? "pendiente",
      origin: (prefill?.origin ?? editTask?.origin ?? "manual") as TaskOrigin,
      sourceAlertId: prefill?.sourceAlertId ?? editTask?.sourceAlertId ?? "",
      sourceAlertType: prefill?.sourceAlertType ?? editTask?.sourceAlertType ?? "",
      calendarEventId: editTask?.calendarEventId ?? "",
      calendarSynced: editTask?.calendarSynced ?? false,
      notes: notes.trim(),
    };

    if (editTask) {
      await updateTask(editTask.id, data);
      toast.success("Tarea actualizada");
    } else {
      await addTask(data);
      toast.success(`Tarea "${title.trim()}" agregada`);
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
            <CheckSquare size={18} className="text-primary" />
            <h2 className="text-lg font-semibold">{editTask ? "Editar tarea" : "Nueva tarea"}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 pb-8">
          {/* Auto-generated badge */}
          {isFromAlert && (
            <div className="flex items-center gap-2 bg-primary/5 border border-primary/20 rounded-xl px-3 py-2">
              <Zap size={13} className="text-primary flex-shrink-0" />
              <p className="text-xs text-primary">Generada automáticamente desde una alerta del sistema</p>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Título *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => { setTitle(e.target.value); setError(""); }}
              placeholder="ej. Contactar proveedor para reponer stock"
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Descripción</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalle de lo que hay que hacer..."
              rows={2}
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {/* Priority */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-2 block">Prioridad</label>
            <div className="grid grid-cols-4 gap-1.5">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={cn(
                    "py-2 rounded-xl border text-xs font-medium transition-all",
                    priority === p ? PRIORITY_STYLES[p] : "border-border bg-secondary/50 text-muted-foreground"
                  )}
                >
                  {TASK_PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-2 block">Categoría</label>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 py-2 rounded-xl border text-xs font-medium transition-all",
                    category === cat
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-secondary/50 text-muted-foreground"
                  )}
                >
                  <span className="text-sm leading-none">{TASK_CATEGORY_ICONS[cat]}</span>
                  <span className="text-[9px]">{TASK_CATEGORY_LABELS[cat]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Date + Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">
                <Calendar size={10} className="inline mr-1" />Fecha
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">
                <Clock size={10} className="inline mr-1" />Horario (opcional)
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          {/* Duration */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-2 block">
              Duración estimada
              <span className="text-primary ml-1">— para Google Calendar</span>
            </label>
            <div className="flex gap-1.5 flex-wrap">
              {DURATION_OPTIONS.map((d) => {
                const label = d < 60 ? `${d}min` : d === 60 ? "1h" : `${d / 60}h`;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setEstimatedMinutes(d)}
                    className={cn(
                      "px-3 py-1.5 rounded-xl border text-xs font-medium transition-all",
                      estimatedMinutes === d
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-secondary/50 text-muted-foreground"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Calendar preview */}
          <div className="bg-secondary/30 border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar size={10} className="text-blue-400" />
                Vista previa Google Calendar
              </p>
              {cal.status === "connected" && editTask?.calendarSynced && (
                <span className="text-xs text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={10} />Sincronizado
                </span>
              )}
              {cal.status === "connected" && !editTask?.calendarSynced && (
                <span className="text-xs text-blue-400 flex items-center gap-1">
                  <Calendar size={10} />Listo para sincronizar
                </span>
              )}
            </div>
            <p className="text-xs font-medium">{title || "Sin título"}</p>
            <p className="text-xs text-muted-foreground">
              {date} {time && `· ${time}`}
              {estimatedMinutes && ` · ${estimatedMinutes < 60 ? `${estimatedMinutes}min` : `${(estimatedMinutes / 60).toFixed(1).replace(".0", "")}h`}`}
              {` · ${TASK_PRIORITY_LABELS[priority]}`}
            </p>
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Notas</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexto adicional..."
              rows={2}
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {error && <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={onClose} className="py-3 rounded-xl bg-secondary border border-border text-sm font-semibold">
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
            >
              {saving ? "Guardando..." : editTask ? "Guardar cambios" : "Crear tarea"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
