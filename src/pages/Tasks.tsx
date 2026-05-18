import { useState, useMemo, useRef } from "react";
import { Link } from "wouter";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, getCurrentDate } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  CheckSquare, Plus, Circle, CheckCircle2, Trash2,
  Calendar, Clock, Zap, ChevronDown, ChevronLeft, ChevronRight,
  List, AlignJustify, LayoutGrid, Shuffle, CalendarCheck,
} from "lucide-react";
import TaskModal from "@/components/TaskModal";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types";
import {
  TASK_PRIORITY_LABELS, TASK_PRIORITY_COLORS, TASK_PRIORITY_DOT,
  TASK_CATEGORY_ICONS, formatEstimatedTime,
} from "@/lib/types";

// ─── Constants ────────────────────────────────────────────────
type CalendarMode = "lista" | "dia" | "semana" | "mes";
type FilterView = "hoy" | "pendientes" | "urgentes" | "completadas" | "todas";

const PRIORITY_ORDER: Record<TaskPriority, number> = { critica: 0, urgente: 1, importante: 2, normal: 3 };

const PRIORITY_BG: Record<TaskPriority, string> = {
  normal: "bg-slate-500/20 border-slate-500/30",
  importante: "bg-blue-500/15 border-blue-500/30",
  urgente: "bg-amber-500/15 border-amber-500/30",
  critica: "bg-red-500/15 border-red-500/30",
};
const PRIORITY_TEXT: Record<TaskPriority, string> = {
  normal: "text-slate-300", importante: "text-blue-300",
  urgente: "text-amber-300", critica: "text-red-300",
};

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 7am–10pm
const SLOT_H = 64; // px per hour

const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const WEEKDAYS_FULL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

// ─── Helpers ──────────────────────────────────────────────────
function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function toDateStr(date: Date): string {
  return date.toISOString().split("T")[0];
}

function parseTime(time: string): { h: number; m: number } | null {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  return { h: h ?? 0, m: m ?? 0 };
}

function formatHour(h: number): string {
  return h === 12 ? "12 PM" : h < 12 ? `${h} AM` : `${h - 12} PM`;
}

// ─── Main Component ───────────────────────────────────────────
export default function Tasks() {
  usePageTracking("agenda", "Agenda");
  const { tasks, updateTask, deleteTask } = useStore();

  const today = getCurrentDate();
  const [mode, setMode] = useState<CalendarMode>("lista");
  const [listFilter, setListFilter] = useState<FilterView>("hoy");
  const [selectedDate, setSelectedDate] = useState(today);
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [monthDate, setMonthDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d;
  });
  const [showModal, setShowModal] = useState(false);
  const [editTask, setEditTask] = useState<Task | undefined>();
  const [prefillDate, setPrefillDate] = useState<string>(today);
  const [prefillTime, setPrefillTime] = useState<string>("");
  const timelineRef = useRef<HTMLDivElement>(null);

  const hasCritical = tasks.some(
    (t) => t.priority === "critica" && t.date === (mode === "dia" ? selectedDate : today) && t.status !== "completada"
  );
  const urgentCount = tasks.filter((t) => (t.priority === "critica" || t.priority === "urgente") && t.status !== "completada" && t.status !== "cancelada").length;
  const doneToday = tasks.filter((t) => t.status === "completada" && t.date === today).length;
  const pendingCount = tasks.filter((t) => t.status === "pendiente").length;

  function openNew(date?: string, time?: string) {
    setEditTask(undefined);
    setPrefillDate(date ?? today);
    setPrefillTime(time ?? "");
    setShowModal(true);
  }
  function openEdit(t: Task) { setEditTask(t); setPrefillDate(t.date); setPrefillTime(t.time ?? ""); setShowModal(true); }

  async function toggleStatus(task: Task) {
    const next: TaskStatus =
      task.status === "pendiente" ? "en_progreso" :
      task.status === "en_progreso" ? "completada" : "pendiente";
    await updateTask(task.id, { status: next });
  }

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Esta tarea será eliminada permanentemente.", variant: "danger" });
    if (!ok) return;
    await deleteTask(id);
    toast.success("Tarea eliminada");
  }

  // Auto-reorganize: assign time slots to unscheduled tasks by priority
  async function handleReorganize() {
    const dayTasks = tasks.filter(
      (t) => t.date === selectedDate && t.status !== "completada" && t.status !== "cancelada"
    ).sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

    let currentHour = 9; // start at 9 AM
    for (const t of dayTasks) {
      if (!t.time) {
        const timeStr = `${String(currentHour).padStart(2, "0")}:00`;
        await updateTask(t.id, { time: timeStr });
        currentHour += Math.ceil((t.estimatedMinutes || 30) / 60) + 0; // back-to-back
        if (currentHour >= 22) break;
      }
    }
  }

  const MODES: { value: CalendarMode; icon: React.ReactNode; label: string }[] = [
    { value: "lista", icon: <List size={14} />, label: "Lista" },
    { value: "dia", icon: <AlignJustify size={14} />, label: "Día" },
    { value: "semana", icon: <LayoutGrid size={14} />, label: "Semana" },
    { value: "mes", icon: <Calendar size={14} />, label: "Mes" },
  ];

  const todayDisplay = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="flex flex-col h-[calc(100dvh-64px)] overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-5 pb-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Calendar size={20} className="text-primary" />
              Agenda
            </h1>
            <p className="text-xs text-muted-foreground capitalize mt-0.5">{todayDisplay}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/calendar-sync">
              <button
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-secondary border border-border text-muted-foreground text-xs font-medium active:scale-95 transition-all hover:text-foreground"
                title="Sincronizar con Google Calendar"
              >
                <CalendarCheck size={15} />
              </button>
            </Link>
            <button
              onClick={() => openNew(mode === "dia" ? selectedDate : today)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold active:scale-95 transition-all"
            >
              <Plus size={15} />Nueva
            </button>
          </div>
        </div>
      </div>

      {/* Stats — only in list mode */}
      {mode === "lista" && tasks.length > 0 && (
        <div className="px-4 mb-2 flex-shrink-0">
          <div className="grid grid-cols-4 gap-1.5">
            <StatPill label="Pendientes" value={pendingCount} color={pendingCount > 0 ? "text-foreground" : "text-muted-foreground"} />
            <StatPill label="Urgentes" value={urgentCount} color={urgentCount > 0 ? "text-amber-400" : "text-muted-foreground"} />
            <StatPill label="Listas hoy" value={doneToday} color="text-emerald-400" />
            <StatPill label="Total" value={tasks.filter(t => t.status !== "cancelada").length} color="text-muted-foreground" />
          </div>
        </div>
      )}

      {/* View mode toggle */}
      <div className="px-4 mb-2 flex-shrink-0">
        <div className="flex bg-secondary rounded-xl p-0.5 border border-border">
          {MODES.map((m) => (
            <button
              key={m.value}
              onClick={() => setMode(m.value)}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all",
                mode === m.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              {m.icon}{m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Critical alert banner */}
      {hasCritical && (mode === "dia" || mode === "lista") && (
        <div className="px-4 mb-2 flex-shrink-0">
          <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/25 rounded-xl px-3 py-2.5">
            <span className="text-base">🚨</span>
            <div className="flex-1">
              <p className="text-xs font-semibold text-red-400">Tarea(s) crítica(s) pendiente(s)</p>
              <p className="text-xs text-muted-foreground">Reorganizá el día automáticamente</p>
            </div>
            <button
              onClick={handleReorganize}
              className="flex items-center gap-1 text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/20 px-2.5 py-1.5 rounded-lg"
            >
              <Shuffle size={11} />Reorganizar
            </button>
          </div>
        </div>
      )}

      {/* Content area */}
      <div className="flex-1 overflow-hidden">
        {mode === "lista" && (
          <ListView
            tasks={tasks} filter={listFilter} setFilter={setListFilter}
            today={today} onToggle={toggleStatus} onEdit={openEdit} onDelete={handleDelete} onNew={() => openNew()}
          />
        )}
        {mode === "dia" && (
          <DayView
            tasks={tasks} date={selectedDate} today={today}
            onDateChange={setSelectedDate}
            onToggle={toggleStatus} onEdit={openEdit} onSlotClick={(time) => openNew(selectedDate, time)}
            ref={timelineRef}
          />
        )}
        {mode === "semana" && (
          <WeekView
            tasks={tasks} weekStart={weekStart} today={today}
            onWeekChange={setWeekStart}
            onDayClick={(d) => { setSelectedDate(d); setMode("dia"); }}
            onTaskClick={openEdit}
          />
        )}
        {mode === "mes" && (
          <MonthView
            tasks={tasks} monthDate={monthDate} today={today}
            onMonthChange={setMonthDate}
            onDayClick={(d) => { setSelectedDate(d); setMode("dia"); }}
          />
        )}
      </div>

      {showModal && (
        <TaskModal
          onClose={() => { setShowModal(false); setEditTask(undefined); }}
          editTask={editTask}
          prefill={editTask ? undefined : { date: prefillDate, time: prefillTime }}
        />
      )}
    </div>
  );
}

// ─── List View ────────────────────────────────────────────────
function ListView({ tasks, filter, setFilter, today, onToggle, onEdit, onDelete, onNew }: {
  tasks: Task[]; filter: FilterView; setFilter: (f: FilterView) => void;
  today: string; onToggle: (t: Task) => void; onEdit: (t: Task) => void;
  onDelete: (id: string) => void; onNew: () => void;
}) {
  const tomorrow = toDateStr(addDays(new Date(), 1));

  const filtered = useMemo(() => {
    let list = tasks;
    switch (filter) {
      case "hoy": list = tasks.filter((t) => t.date === today && t.status !== "cancelada"); break;
      case "pendientes": list = tasks.filter((t) => t.status === "pendiente" || t.status === "en_progreso"); break;
      case "urgentes": list = tasks.filter((t) => (t.priority === "urgente" || t.priority === "critica") && t.status !== "completada" && t.status !== "cancelada"); break;
      case "completadas": list = tasks.filter((t) => t.status === "completada"); break;
      case "todas": list = tasks.filter((t) => t.status !== "cancelada"); break;
    }
    return [...list].sort((a, b) => {
      if (a.status === "completada" && b.status !== "completada") return 1;
      if (b.status === "completada" && a.status !== "completada") return -1;
      return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.date.localeCompare(b.date);
    });
  }, [tasks, filter, today]);

  const grouped = useMemo(() => {
    if (filter !== "todas" && filter !== "pendientes") return null;
    const groups: Record<string, Task[]> = {};
    filtered.forEach((t) => {
      const key = t.date < today ? "Vencidas" : t.date === today ? "Hoy" : t.date === tomorrow ? "Mañana" : new Date(t.date + "T12:00:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "short" });
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    });
    return groups;
  }, [filtered, filter, today, tomorrow]);

  const FILTERS: { v: FilterView; label: string }[] = [
    { v: "hoy", label: "Hoy" }, { v: "urgentes", label: "🔥 Urgentes" },
    { v: "pendientes", label: "Pendientes" }, { v: "completadas", label: "✓ Listas" }, { v: "todas", label: "Todas" },
  ];

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 mb-2 flex-shrink-0">
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {FILTERS.map((f) => (
            <button key={f.v} onClick={() => setFilter(f.v)}
              className={cn("flex-shrink-0 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all",
                filter === f.v ? "bg-primary/10 border-primary/30 text-primary" : "bg-secondary border-border text-muted-foreground"
              )}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 space-y-2 pb-4">
        {filtered.length === 0 ? (
          <EmptyState filter={filter} onNew={onNew} />
        ) : grouped ? (
          Object.entries(grouped).map(([group, groupTasks]) => (
            <div key={group}>
              <p className="text-xs font-semibold text-muted-foreground mb-1.5 mt-3 uppercase tracking-wide">{group}</p>
              <div className="space-y-2">
                {groupTasks.map((t) => <TaskCard key={t.id} task={t} today={today} onToggle={() => onToggle(t)} onEdit={() => onEdit(t)} onDelete={() => onDelete(t.id)} />)}
              </div>
            </div>
          ))
        ) : (
          filtered.map((t) => <TaskCard key={t.id} task={t} today={today} onToggle={() => onToggle(t)} onEdit={() => onEdit(t)} onDelete={() => onDelete(t.id)} />)
        )}
      </div>
    </div>
  );
}

// ─── Day View ─────────────────────────────────────────────────
const DayView = function DayView({ tasks, date, today, onDateChange, onToggle, onEdit, onSlotClick, ref: _ref }: {
  tasks: Task[]; date: string; today: string;
  onDateChange: (d: string) => void;
  onToggle: (t: Task) => void; onEdit: (t: Task) => void; onSlotClick: (time: string) => void;
  ref?: React.RefObject<HTMLDivElement>;
}) {
  const dayTasks = tasks.filter((t) => t.date === date && t.status !== "cancelada");
  const timed = dayTasks.filter((t) => !!t.time).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const allDay = dayTasks.filter((t) => !t.time);
  const dateObj = new Date(date + "T12:00:00");
  const label = date === today ? "Hoy" : date === toDateStr(addDays(new Date(), 1)) ? "Mañana" : dateObj.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "short" });

  function prevDay() { onDateChange(toDateStr(addDays(new Date(date + "T12:00:00"), -1))); }
  function nextDay() { onDateChange(toDateStr(addDays(new Date(date + "T12:00:00"), 1))); }

  // Find current hour for "now" indicator
  const nowHour = new Date().getHours();
  const nowMin = new Date().getMinutes();
  const showNow = date === today && nowHour >= 7 && nowHour < 23;
  const nowTop = (nowHour - 7) * SLOT_H + (nowMin / 60) * SLOT_H;

  return (
    <div className="h-full flex flex-col">
      {/* Date nav */}
      <div className="px-4 mb-2 flex items-center gap-3 flex-shrink-0">
        <button onClick={prevDay} className="p-1.5 rounded-lg bg-secondary border border-border text-muted-foreground"><ChevronLeft size={15} /></button>
        <div className="flex-1 text-center">
          <p className="text-sm font-semibold capitalize">{label}</p>
          <p className="text-xs text-muted-foreground">{dateObj.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" })}</p>
        </div>
        <button onClick={nextDay} className="p-1.5 rounded-lg bg-secondary border border-border text-muted-foreground"><ChevronRight size={15} /></button>
      </div>

      {/* All-day tasks */}
      {allDay.length > 0 && (
        <div className="px-4 mb-2 flex-shrink-0">
          <p className="text-xs text-muted-foreground mb-1.5 font-medium uppercase tracking-wide">Sin horario definido</p>
          <div className="space-y-1.5">
            {allDay.map((t) => (
              <CalendarChip key={t.id} task={t} onEdit={() => onEdit(t)} onToggle={() => onToggle(t)} compact />
            ))}
          </div>
        </div>
      )}

      {/* Timeline */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="relative" style={{ height: `${HOURS.length * SLOT_H}px` }}>
          {/* Hour lines */}
          {HOURS.map((h) => (
            <div key={h} className="absolute left-0 right-0 flex items-start" style={{ top: `${(h - 7) * SLOT_H}px` }}>
              <span className="text-[10px] text-muted-foreground/50 w-12 flex-shrink-0 -mt-2 select-none">{formatHour(h)}</span>
              <div className="flex-1 border-t border-border/40 mt-0" />
            </div>
          ))}

          {/* Clickable half-hour slots */}
          {HOURS.flatMap((h) => [0, 30].map((m) => {
            const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
            return (
              <div key={timeStr} className="absolute left-12 right-0 h-8 hover:bg-primary/3 cursor-pointer transition-colors rounded-r-lg"
                style={{ top: `${(h - 7) * SLOT_H + (m / 60) * SLOT_H}px` }}
                onClick={() => onSlotClick(timeStr)} />
            );
          }))}

          {/* Now indicator */}
          {showNow && (
            <div className="absolute left-12 right-0 flex items-center pointer-events-none z-20" style={{ top: `${nowTop}px` }}>
              <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 -ml-1" />
              <div className="flex-1 h-px bg-primary" />
            </div>
          )}

          {/* Task blocks */}
          {timed.map((t) => {
            const parsed = parseTime(t.time);
            if (!parsed) return null;
            const { h, m } = parsed;
            if (h < 7 || h >= 23) return null;
            const top = (h - 7) * SLOT_H + (m / 60) * SLOT_H;
            const height = Math.max((t.estimatedMinutes / 60) * SLOT_H, 28);
            return (
              <div
                key={t.id}
                className={cn("absolute left-12 right-0 rounded-xl border px-2 py-1.5 cursor-pointer transition-all active:scale-[0.98] z-10", PRIORITY_BG[t.priority])}
                style={{ top: `${top + 2}px`, height: `${height - 4}px` }}
                onClick={() => onEdit(t)}
              >
                <div className="flex items-start gap-1.5 h-full">
                  <button onClick={(e) => { e.stopPropagation(); onToggle(t); }} className={cn("flex-shrink-0 mt-0.5", t.status === "completada" ? "text-emerald-400" : "text-muted-foreground/40")}>
                    {t.status === "completada" ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                  </button>
                  <div className="flex-1 min-w-0 overflow-hidden">
                    <p className={cn("text-xs font-medium leading-tight truncate", PRIORITY_TEXT[t.priority], t.status === "completada" && "line-through opacity-60")}>{t.title}</p>
                    {height > 42 && <p className="text-[10px] text-muted-foreground truncate">{TASK_CATEGORY_ICONS[t.category]} {formatEstimatedTime(t.estimatedMinutes)}</p>}
                  </div>
                  {t.origin === "automatico" && <Zap size={9} className="text-primary flex-shrink-0 mt-0.5" />}
                </div>
              </div>
            );
          })}
        </div>

        {dayTasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Calendar size={36} className="text-muted-foreground/20 mb-2" />
            <p className="text-sm text-muted-foreground">Día libre</p>
            <p className="text-xs text-muted-foreground/60 mt-0.5">Tocá cualquier horario para agregar una tarea</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Week View ────────────────────────────────────────────────
function WeekView({ tasks, weekStart, today, onWeekChange, onDayClick, onTaskClick }: {
  tasks: Task[]; weekStart: Date; today: string;
  onWeekChange: (ws: Date) => void;
  onDayClick: (d: string) => void; onTaskClick: (t: Task) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekLabel = `${days[0].toLocaleDateString("es-AR", { day: "numeric", month: "short" })} — ${days[6].toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" })}`;

  function prevWeek() { onWeekChange(addDays(weekStart, -7)); }
  function nextWeek() { onWeekChange(addDays(weekStart, 7)); }

  return (
    <div className="h-full flex flex-col">
      {/* Nav */}
      <div className="px-4 mb-2 flex items-center gap-3 flex-shrink-0">
        <button onClick={prevWeek} className="p-1.5 rounded-lg bg-secondary border border-border text-muted-foreground"><ChevronLeft size={15} /></button>
        <p className="flex-1 text-center text-xs font-medium text-muted-foreground">{weekLabel}</p>
        <button onClick={nextWeek} className="p-1.5 rounded-lg bg-secondary border border-border text-muted-foreground"><ChevronRight size={15} /></button>
      </div>

      {/* Day headers */}
      <div className="px-4 grid grid-cols-7 gap-1 mb-2 flex-shrink-0">
        {days.map((d) => {
          const ds = toDateStr(d);
          const isToday = ds === today;
          const count = tasks.filter((t) => t.date === ds && t.status !== "completada" && t.status !== "cancelada").length;
          return (
            <button key={ds} onClick={() => onDayClick(ds)} className={cn("flex flex-col items-center py-2 rounded-xl transition-all", isToday ? "bg-primary/10 border border-primary/30" : "border border-transparent hover:bg-secondary")}>
              <span className="text-[9px] text-muted-foreground uppercase">{WEEKDAYS_SHORT[d.getDay()]}</span>
              <span className={cn("text-sm font-bold mt-0.5", isToday ? "text-primary" : "text-foreground")}>{d.getDate()}</span>
              {count > 0 && <span className={cn("text-[8px] font-bold mt-0.5", isToday ? "text-primary" : "text-muted-foreground")}>{count}</span>}
            </button>
          );
        })}
      </div>

      {/* Tasks per day */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="grid grid-cols-7 gap-1 items-start">
          {days.map((d) => {
            const ds = toDateStr(d);
            const dayTasks = tasks.filter((t) => t.date === ds && t.status !== "cancelada").sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
            return (
              <div key={ds} className="space-y-1 min-h-16">
                {dayTasks.slice(0, 4).map((t) => (
                  <div key={t.id} onClick={() => onTaskClick(t)}
                    className={cn("w-full rounded-lg border px-1.5 py-1 cursor-pointer transition-all active:scale-95", PRIORITY_BG[t.priority])}>
                    <p className={cn("text-[9px] font-medium leading-tight line-clamp-2", PRIORITY_TEXT[t.priority], t.status === "completada" && "line-through opacity-50")}>{t.title}</p>
                    {t.time && <p className="text-[8px] text-muted-foreground">{t.time}</p>}
                  </div>
                ))}
                {dayTasks.length > 4 && (
                  <button onClick={() => onDayClick(ds)} className="w-full text-[9px] text-muted-foreground text-center">+{dayTasks.length - 4} más</button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Month View ───────────────────────────────────────────────
function MonthView({ tasks, monthDate, today, onMonthChange, onDayClick }: {
  tasks: Task[]; monthDate: Date; today: string;
  onMonthChange: (d: Date) => void;
  onDayClick: (d: string) => void;
}) {
  function prevMonth() { const d = new Date(monthDate); d.setMonth(d.getMonth() - 1); onMonthChange(d); }
  function nextMonth() { const d = new Date(monthDate); d.setMonth(d.getMonth() + 1); onMonthChange(d); }

  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: firstDay }, () => null).concat(
    Array.from({ length: daysInMonth }, (_, i) => i + 1)
  );
  // Pad to full rows
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="h-full flex flex-col">
      {/* Nav */}
      <div className="px-4 mb-3 flex items-center gap-3 flex-shrink-0">
        <button onClick={prevMonth} className="p-1.5 rounded-lg bg-secondary border border-border text-muted-foreground"><ChevronLeft size={15} /></button>
        <p className="flex-1 text-center text-sm font-semibold">{MONTHS[month]} {year}</p>
        <button onClick={nextMonth} className="p-1.5 rounded-lg bg-secondary border border-border text-muted-foreground"><ChevronRight size={15} /></button>
      </div>

      {/* Weekday headers */}
      <div className="px-4 grid grid-cols-7 mb-1 flex-shrink-0">
        {WEEKDAYS_SHORT.map((d) => (
          <div key={d} className="text-center text-[10px] text-muted-foreground font-medium py-1">{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, i) => {
            if (!day) return <div key={`empty-${i}`} />;
            const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const dayTasks = tasks.filter((t) => t.date === ds && t.status !== "cancelada");
            const isToday = ds === today;
            const highestPriority = dayTasks.reduce<TaskPriority | null>((acc, t) => {
              if (!acc) return t.priority;
              return PRIORITY_ORDER[t.priority] < PRIORITY_ORDER[acc] ? t.priority : acc;
            }, null);

            const dotColor = highestPriority
              ? { critica: "bg-red-400", urgente: "bg-amber-400", importante: "bg-blue-400", normal: "bg-slate-400" }[highestPriority]
              : null;

            return (
              <button key={ds} onClick={() => onDayClick(ds)}
                className={cn("flex flex-col items-center py-2 rounded-xl min-h-12 transition-all",
                  isToday ? "bg-primary/10 border border-primary/30" : "border border-transparent hover:bg-secondary"
                )}>
                <span className={cn("text-sm font-semibold", isToday ? "text-primary" : "text-foreground")}>{day}</span>
                <div className="flex gap-0.5 mt-1 flex-wrap justify-center">
                  {dayTasks.slice(0, 3).map((t, idx) => (
                    <div key={idx} className={cn("w-1.5 h-1.5 rounded-full", { critica: "bg-red-400", urgente: "bg-amber-400", importante: "bg-blue-400", normal: "bg-slate-400" }[t.priority])} />
                  ))}
                  {dayTasks.length > 3 && <span className="text-[8px] text-muted-foreground">+{dayTasks.length - 3}</span>}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-4 flex items-center gap-3 flex-wrap">
          <p className="text-xs text-muted-foreground mr-1">Leyenda:</p>
          {(["critica", "urgente", "importante", "normal"] as TaskPriority[]).map((p) => (
            <div key={p} className="flex items-center gap-1">
              <div className={cn("w-2 h-2 rounded-full", TASK_PRIORITY_DOT[p])} />
              <span className="text-xs text-muted-foreground">{TASK_PRIORITY_LABELS[p]}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Task Card (List view) ────────────────────────────────────
function TaskCard({ task, today, onToggle, onEdit, onDelete }: {
  task: Task; today: string; onToggle: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const isDone = task.status === "completada";
  const isInProgress = task.status === "en_progreso";
  const isOverdue = task.date < today && !isDone;

  return (
    <div className={cn("rounded-2xl border p-3.5 transition-all",
      isDone ? "border-border/50 opacity-60"
      : isOverdue ? "border-red-500/20 bg-red-500/3"
      : task.priority === "critica" ? "border-red-500/25 bg-red-500/3"
      : task.priority === "urgente" ? "border-amber-500/20"
      : "border-border bg-card"
    )}>
      <div className="flex items-start gap-3">
        <button onClick={onToggle} className={cn("mt-0.5 flex-shrink-0 transition-all",
          isDone ? "text-emerald-400" : isInProgress ? "text-blue-400" : "text-muted-foreground/40 hover:text-muted-foreground"
        )}>
          {isDone ? <CheckCircle2 size={20} /> : isInProgress ? <CheckCircle2 size={20} strokeWidth={1.5} /> : <Circle size={20} />}
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", TASK_PRIORITY_DOT[task.priority])} />
                <p className={cn("text-sm font-medium leading-tight", isDone && "line-through text-muted-foreground")}>{task.title}</p>
              </div>
              {task.description && <p className="text-xs text-muted-foreground truncate ml-3">{task.description}</p>}
            </div>
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <button onClick={onEdit} className="p-1 text-muted-foreground/40 hover:text-primary transition-colors"><ChevronDown size={13} /></button>
              <button onClick={onDelete} className="p-1 text-muted-foreground/40 hover:text-red-400 transition-colors"><Trash2 size={13} /></button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap ml-3">
            <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", TASK_PRIORITY_COLORS[task.priority])}>{TASK_PRIORITY_LABELS[task.priority]}</span>
            <span className="text-xs text-muted-foreground">{TASK_CATEGORY_ICONS[task.category]}</span>
            {task.time && <span className="text-xs text-muted-foreground flex items-center gap-0.5"><Clock size={9} />{task.time}</span>}
            {task.estimatedMinutes > 0 && <span className="text-xs text-muted-foreground">{formatEstimatedTime(task.estimatedMinutes)}</span>}
            {task.origin === "automatico" && <span className="text-xs text-primary flex items-center gap-0.5"><Zap size={9} />auto</span>}
            {isOverdue && <span className="text-xs text-red-400 font-medium">Vencida</span>}
            {isInProgress && <span className="text-xs text-blue-400 font-medium">En progreso</span>}
            {task.date !== today && !isDone && (
              <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                <Calendar size={9} />
                {new Date(task.date + "T12:00:00").toLocaleDateString("es-AR", { day: "2-digit", month: "short" })}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Calendar Chip (Day view all-day) ─────────────────────────
function CalendarChip({ task, onEdit, onToggle, compact }: {
  task: Task; onEdit: () => void; onToggle: () => void; compact?: boolean;
}) {
  return (
    <div onClick={onEdit} className={cn("flex items-center gap-2 rounded-xl border px-2.5 py-2 cursor-pointer transition-all active:scale-[0.98]", PRIORITY_BG[task.priority])}>
      <button onClick={(e) => { e.stopPropagation(); onToggle(); }} className={cn("flex-shrink-0", task.status === "completada" ? "text-emerald-400" : "text-muted-foreground/40")}>
        {task.status === "completada" ? <CheckCircle2 size={14} /> : <Circle size={14} />}
      </button>
      <p className={cn("text-xs font-medium truncate flex-1", PRIORITY_TEXT[task.priority], task.status === "completada" && "line-through opacity-60")}>{task.title}</p>
      <span className="text-[10px] text-muted-foreground flex-shrink-0">{TASK_CATEGORY_ICONS[task.category]}</span>
      {task.origin === "automatico" && <Zap size={10} className="text-primary flex-shrink-0" />}
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────
function EmptyState({ filter, onNew }: { filter: FilterView; onNew: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <CheckCircle2 size={48} className={cn("mb-3", filter === "completadas" ? "text-emerald-400/40" : "text-muted-foreground/20")} />
      <p className="text-sm font-medium text-muted-foreground">
        {filter === "hoy" ? "No hay tareas para hoy"
          : filter === "completadas" ? "Sin tareas completadas"
          : filter === "urgentes" ? "Sin tareas urgentes" : "Sin tareas"}
      </p>
      <p className="text-xs text-muted-foreground/60 mt-1">
        {filter === "hoy" ? "Creá una tarea o convertí una alerta del Centro" : "Cambiá el filtro o creá una nueva"}
      </p>
      <button onClick={onNew} className="mt-4 px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl">Nueva tarea</button>
    </div>
  );
}

// ─── Stat Pill ────────────────────────────────────────────────
function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-card border border-border rounded-xl px-2 py-2 text-center">
      <p className={cn("text-lg font-bold", color)}>{value}</p>
      <p className="text-[9px] text-muted-foreground">{label}</p>
    </div>
  );
}

