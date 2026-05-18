import { useState } from "react";
import { useStore } from "@/lib/store";
import {
  AREA_LABELS,
  AREA_COLORS,
  PRIORITY_COLORS,
  getCurrentDay,
  cn,
} from "@/lib/utils";
import { Plus, X, Check, Trash2, ChevronDown } from "lucide-react";
import type { Task } from "@/lib/types";
import { format, addDays, startOfWeek, parseISO } from "date-fns";
import { es } from "date-fns/locale";

type Area = Task["area"];
type Priority = Task["priority"];
type Status = Task["status"];

const AREAS: Area[] = ["marketing", "ventas", "operaciones", "shopify", "finanzas"];
const PRIORITIES: Priority[] = ["alta", "media", "baja"];
const STATUSES: { value: Status; label: string }[] = [
  { value: "pendiente", label: "Pendiente" },
  { value: "en_progreso", label: "En progreso" },
  { value: "completada", label: "Completada" },
];

const STATUS_COLORS: Record<Status, string> = {
  pendiente: "text-muted-foreground",
  en_progreso: "text-amber-400",
  completada: "text-emerald-400",
};

const AREA_FILTER_LABELS = [{ value: "all", label: "Todas" }, ...AREAS.map((a) => ({ value: a, label: AREA_LABELS[a] }))];

interface TaskForm {
  title: string;
  area: Area;
  priority: Priority;
  date: string;
  status: Status;
  kpi: string;
}

const EMPTY_FORM: TaskForm = {
  title: "",
  area: "marketing",
  priority: "media",
  date: getCurrentDay(),
  status: "pendiente",
  kpi: "",
};

export default function Calendar() {
  const { state, addTask, updateTask, deleteTask } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [areaFilter, setAreaFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [form, setForm] = useState<TaskForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const today = getCurrentDay();

  const filtered = state.tasks
    .filter((t) => (areaFilter === "all" || t.area === areaFilter))
    .filter((t) => (statusFilter === "all" || t.status === statusFilter))
    .sort((a, b) => {
      const orderP = { alta: 0, media: 1, baja: 2 };
      const orderS = { pendiente: 0, en_progreso: 1, completada: 2 };
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (orderS[a.status] !== orderS[b.status]) return orderS[a.status] - orderS[b.status];
      return orderP[a.priority] - orderP[b.priority];
    });

  // Group by date
  const grouped = filtered.reduce<Record<string, Task[]>>((acc, t) => {
    if (!acc[t.date]) acc[t.date] = [];
    acc[t.date].push(t);
    return acc;
  }, {});

  const sortedDates = Object.keys(grouped).sort();

  const completedToday = state.tasks.filter((t) => t.date === today && t.status === "completada").length;
  const totalToday = state.tasks.filter((t) => t.date === today).length;
  const pendingToday = state.tasks.filter((t) => t.date === today && t.status !== "completada").length;

  function openAdd() {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
  }

  function openEdit(t: Task) {
    setForm({ title: t.title, area: t.area, priority: t.priority, date: t.date, status: t.status, kpi: t.kpi || "" });
    setEditingId(t.id);
    setShowForm(true);
  }

  function handleSave() {
    if (!form.title) return;
    if (editingId) {
      updateTask(editingId, form);
    } else {
      addTask(form);
    }
    setShowForm(false);
  }

  function toggleStatus(task: Task) {
    const next: Status = task.status === "completada" ? "pendiente" : task.status === "pendiente" ? "en_progreso" : "completada";
    updateTask(task.id, { status: next });
  }

  function formatDateLabel(dateStr: string) {
    const d = parseISO(dateStr);
    if (dateStr === today) return "Hoy";
    return format(d, "EEEE d MMM", { locale: es });
  }

  return (
    <div className="page-transition px-4 pt-5 pb-4 space-y-4 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Tareas</h1>
          {totalToday > 0 && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {completedToday}/{totalToday} completadas hoy
            </p>
          )}
        </div>
        <button
          data-testid="button-add-task"
          onClick={openAdd}
          className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium transition-all active:scale-95"
        >
          <Plus size={15} /> Nueva
        </button>
      </div>

      {/* Today summary */}
      {totalToday > 0 && (
        <div className="bg-card border border-border rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Progreso de hoy</p>
            <span className="text-sm font-semibold text-foreground">{Math.round((completedToday / totalToday) * 100)}%</span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 rounded-full transition-all duration-700"
              style={{ width: `${(completedToday / totalToday) * 100}%` }}
            />
          </div>
          {pendingToday > 0 && (
            <p className="text-xs text-muted-foreground mt-2">{pendingToday} tarea{pendingToday > 1 ? "s" : ""} pendiente{pendingToday > 1 ? "s" : ""}</p>
          )}
        </div>
      )}

      {/* Area filter */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
        {AREA_FILTER_LABELS.map((f) => (
          <button
            key={f.value}
            data-testid={`area-filter-${f.value}`}
            onClick={() => setAreaFilter(f.value)}
            className={cn(
              "shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all border",
              areaFilter === f.value
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card text-muted-foreground border-border hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Status filter */}
      <div className="flex gap-2">
        {[{ value: "all", label: "Todas" }, ...STATUSES].map((f) => (
          <button
            key={f.value}
            onClick={() => setStatusFilter(f.value as Status | "all")}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-medium transition-all border",
              statusFilter === f.value
                ? "bg-secondary text-foreground border-secondary"
                : "text-muted-foreground border-transparent hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Task list by date */}
      {sortedDates.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <p className="text-sm">No hay tareas</p>
          <p className="text-xs mt-1">Toca "Nueva" para agregar una</p>
        </div>
      ) : (
        <div className="space-y-5">
          {sortedDates.map((date) => (
            <div key={date}>
              <p className={cn(
                "text-xs font-semibold uppercase tracking-wider mb-2 capitalize",
                date === today ? "text-primary" : "text-muted-foreground"
              )}>
                {formatDateLabel(date)}
              </p>
              <div className="space-y-2">
                {grouped[date].map((task) => (
                  <div
                    key={task.id}
                    data-testid={`task-${task.id}`}
                    className={cn(
                      "bg-card border border-border rounded-xl p-3.5 flex items-start gap-3",
                      task.status === "completada" && "opacity-60"
                    )}
                  >
                    {/* Status toggle */}
                    <button
                      data-testid={`button-toggle-task-${task.id}`}
                      onClick={() => toggleStatus(task)}
                      className={cn(
                        "mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                        task.status === "completada"
                          ? "bg-emerald-400/20 border-emerald-400"
                          : task.status === "en_progreso"
                          ? "border-amber-400 bg-amber-400/20"
                          : "border-border hover:border-primary"
                      )}
                    >
                      {task.status === "completada" && <Check size={10} className="text-emerald-400" />}
                      {task.status === "en_progreso" && <div className="w-2 h-2 rounded-full bg-amber-400" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p className={cn(
                        "text-sm font-medium text-foreground",
                        task.status === "completada" && "line-through text-muted-foreground"
                      )}>
                        {task.title}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className={cn("text-[10px] px-2 py-0.5 rounded-full border font-medium", AREA_COLORS[task.area])}>
                          {AREA_LABELS[task.area]}
                        </span>
                        <span className={cn("text-[10px] font-semibold uppercase", PRIORITY_COLORS[task.priority])}>
                          {task.priority}
                        </span>
                        <span className={cn("text-[10px]", STATUS_COLORS[task.status])}>
                          {STATUSES.find((s) => s.value === task.status)?.label}
                        </span>
                        {task.kpi && (
                          <span className="text-[10px] text-muted-foreground truncate">KPI: {task.kpi}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        data-testid={`button-edit-task-${task.id}`}
                        onClick={() => openEdit(task)}
                        className="p-1.5 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <ChevronDown size={13} />
                      </button>
                      <button
                        data-testid={`button-delete-task-${task.id}`}
                        onClick={() => deleteTask(task.id)}
                        className="p-1.5 text-muted-foreground hover:text-red-400 transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit task modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && setShowForm(false)}
        >
          <div className="w-full max-w-lg bg-card rounded-t-2xl border-t border-x border-border shadow-2xl" style={{ maxHeight: "90dvh", overflowY: "auto" }}>
            <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
              <h2 className="font-semibold">{editingId ? "Editar tarea" : "Nueva tarea"}</h2>
              <button onClick={() => setShowForm(false)} className="text-muted-foreground p-1"><X size={20} /></button>
            </div>
            <div className="p-4 space-y-4">
              {/* Title */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">Título *</label>
                <input
                  data-testid="input-task-title"
                  type="text"
                  placeholder="¿Qué hay que hacer?"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-4 py-3 bg-muted border border-input rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring"
                  autoFocus
                />
              </div>

              {/* Area */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">Área</label>
                <div className="grid grid-cols-3 gap-2">
                  {AREAS.map((a) => (
                    <button
                      key={a}
                      onClick={() => setForm((f) => ({ ...f, area: a }))}
                      className={cn(
                        "px-2 py-2 rounded-xl text-xs font-medium border transition-all",
                        form.area === a ? AREA_COLORS[a] : "bg-muted border-border text-muted-foreground"
                      )}
                    >
                      {AREA_LABELS[a]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Priority */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">Prioridad</label>
                <div className="flex gap-2">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p}
                      onClick={() => setForm((f) => ({ ...f, priority: p }))}
                      className={cn(
                        "flex-1 py-2 rounded-xl text-xs font-semibold border transition-all capitalize",
                        form.priority === p
                          ? p === "alta" ? "bg-red-500/15 border-red-500/30 text-red-400"
                            : p === "media" ? "bg-amber-500/15 border-amber-500/30 text-amber-400"
                            : "bg-muted border-border text-muted-foreground"
                          : "bg-muted border-transparent text-muted-foreground"
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">Estado</label>
                <div className="flex gap-2">
                  {STATUSES.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => setForm((f) => ({ ...f, status: s.value }))}
                      className={cn(
                        "flex-1 py-2 rounded-xl text-xs font-medium border transition-all",
                        form.status === s.value ? "bg-secondary border-secondary text-foreground" : "bg-muted border-transparent text-muted-foreground"
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">Fecha</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full px-4 py-3 bg-muted border border-input rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {/* KPI */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">KPI relacionado (opcional)</label>
                <input
                  type="text"
                  placeholder="ej: Meta mensual, Videos semana..."
                  value={form.kpi}
                  onChange={(e) => setForm((f) => ({ ...f, kpi: e.target.value }))}
                  className="w-full px-4 py-3 bg-muted border border-input rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <button
                data-testid="button-save-task"
                onClick={handleSave}
                disabled={!form.title}
                className="w-full py-4 bg-primary text-primary-foreground rounded-xl font-semibold disabled:opacity-40 transition-all active:scale-[0.98]"
              >
                {editingId ? "Guardar cambios" : "Crear tarea"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
