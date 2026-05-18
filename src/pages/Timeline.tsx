import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { cn, formatCurrency, formatCurrencyCompact } from "@/lib/utils";
import { generateAlerts } from "@/lib/automations";
import {
  ShoppingCart, CheckCircle2, AlertTriangle, Clock,
  Package, Target, Zap, Calendar,
} from "lucide-react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { es } from "date-fns/locale";

// ─── Types ────────────────────────────────────────────────────

type EventType = "venta" | "tarea_completada" | "tarea_pendiente" | "alerta" | "meta_completada";

interface TimelineEvent {
  id: string;
  type: EventType;
  title: string;
  sub: string;
  date: string;      // YYYY-MM-DD
  time?: string;
  amount?: number;
  profit?: number;
  priority?: string;
  icon: React.ReactNode;
  color: string;
  dotColor: string;
}

const TYPE_COLORS: Record<EventType, string> = {
  venta:            "border-emerald-500/20 bg-emerald-500/5",
  tarea_completada: "border-blue-500/20 bg-blue-500/5",
  tarea_pendiente:  "border-border bg-card",
  alerta:           "border-amber-500/20 bg-amber-500/5",
  meta_completada:  "border-purple-500/20 bg-purple-500/5",
};

const DOT_COLORS: Record<EventType, string> = {
  venta:            "bg-emerald-400",
  tarea_completada: "bg-blue-400",
  tarea_pendiente:  "bg-slate-500",
  alerta:           "bg-amber-400",
  meta_completada:  "bg-purple-400",
};

// ─── Component ────────────────────────────────────────────────

export default function Timeline() {
  const { products, sales, goals, tasks, movements } = useStore();

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];

  // Build unified timeline events from last 30 days
  const cutoff = new Date(now); cutoff.setDate(now.getDate() - 30);

  const events = useMemo((): TimelineEvent[] => {
    const evts: TimelineEvent[] = [];

    // ── Sales ──────────────────────────────────────────────────
    sales
      .filter((s) => new Date(s.date + "T12:00:00") >= cutoff)
      .forEach((s) => {
        evts.push({
          id: `venta:${s.id}`,
          type: "venta",
          title: `Venta: ${s.productName}`,
          sub: `${s.quantity} u. · ${formatCurrency(s.totalRevenue)}`,
          date: s.date,
          amount: s.totalRevenue,
          profit: s.profit,
          icon: <ShoppingCart size={13} className="text-emerald-400" />,
          color: TYPE_COLORS.venta,
          dotColor: DOT_COLORS.venta,
        });
      });

    // ── Tasks completed ───────────────────────────────────────
    tasks
      .filter((t) => t.status === "completada" && t.date >= cutoff.toISOString().split("T")[0])
      .forEach((t) => {
        evts.push({
          id: `task_done:${t.id}`,
          type: "tarea_completada",
          title: `✓ ${t.title}`,
          sub: `${t.category} · completada`,
          date: t.date,
          time: t.time,
          icon: <CheckCircle2 size={13} className="text-blue-400" />,
          color: TYPE_COLORS.tarea_completada,
          dotColor: DOT_COLORS.tarea_completada,
        });
      });

    // ── Today's pending tasks (upcoming) ─────────────────────
    tasks
      .filter((t) => t.date === todayStr && t.status !== "completada" && t.status !== "cancelada")
      .forEach((t) => {
        const prioBorder = t.priority === "critica" ? "border-red-500/25 bg-red-500/5"
          : t.priority === "urgente" ? "border-amber-500/25 bg-amber-500/5"
          : TYPE_COLORS.tarea_pendiente;
        const prioDot = t.priority === "critica" ? "bg-red-400"
          : t.priority === "urgente" ? "bg-amber-400"
          : DOT_COLORS.tarea_pendiente;
        evts.push({
          id: `task_pending:${t.id}`,
          type: "tarea_pendiente",
          title: t.title,
          sub: `${t.category} · ${t.priority}${t.time ? ` · ${t.time}` : ""}`,
          date: t.date,
          time: t.time,
          priority: t.priority,
          icon: <Clock size={13} className={t.priority === "critica" ? "text-red-400" : t.priority === "urgente" ? "text-amber-400" : "text-slate-400"} />,
          color: prioBorder,
          dotColor: prioDot,
        });
      });

    // ── Goals completed ───────────────────────────────────────
    goals
      .filter((g) => g.status === "completada")
      .forEach((g) => {
        const completedDate = g.deadline ?? todayStr;
        if (completedDate >= cutoff.toISOString().split("T")[0]) {
          evts.push({
            id: `goal_done:${g.id}`,
            type: "meta_completada",
            title: `🎯 Meta completada: ${g.title}`,
            sub: `${g.targetValue} ${g.unit} alcanzado`,
            date: completedDate,
            icon: <Target size={13} className="text-purple-400" />,
            color: TYPE_COLORS.meta_completada,
            dotColor: DOT_COLORS.meta_completada,
          });
        }
      });

    // ── Active alerts (current only) ──────────────────────────
    const alerts = generateAlerts(products, sales, goals, movements);
    const topAlerts = alerts
      .filter((a) => a.priority === "critica" || a.priority === "urgente")
      .slice(0, 5);
    topAlerts.forEach((a) => {
      evts.push({
        id: `alerta:${a.id}`,
        type: "alerta",
        title: a.title,
        sub: a.description.slice(0, 80),
        date: todayStr,
        icon: <AlertTriangle size={13} className="text-amber-400" />,
        color: TYPE_COLORS.alerta,
        dotColor: DOT_COLORS.alerta,
      });
    });

    // ── Sort: date desc, time desc ─────────────────────────────
    return evts.sort((a, b) => {
      const dateComp = b.date.localeCompare(a.date);
      if (dateComp !== 0) return dateComp;
      if (a.time && b.time) return b.time.localeCompare(a.time);
      return 0;
    });
  }, [products, sales, goals, tasks, movements, todayStr]);

  // Group by date
  const grouped = useMemo(() => {
    const map = new Map<string, TimelineEvent[]>();
    events.forEach((e) => {
      const group = map.get(e.date) ?? [];
      group.push(e);
      map.set(e.date, group);
    });
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [events]);

  // Stats strip
  const stats = useMemo(() => {
    const salesEvents = events.filter((e) => e.type === "venta");
    const totalRev = salesEvents.reduce((s, e) => s + (e.amount ?? 0), 0);
    const doneToday = events.filter((e) => e.type === "tarea_completada" && e.date === todayStr).length;
    const pendingToday = events.filter((e) => e.type === "tarea_pendiente" && e.date === todayStr).length;
    const alertCount = events.filter((e) => e.type === "alerta").length;
    return { totalRev, salesCount: salesEvents.length, doneToday, pendingToday, alertCount };
  }, [events, todayStr]);

  function dateLabel(dateStr: string): string {
    try {
      const d = parseISO(dateStr + "T12:00:00");
      if (isToday(d)) return "Hoy";
      if (isYesterday(d)) return "Ayer";
      return format(d, "EEEE d 'de' MMMM", { locale: es });
    } catch { return dateStr; }
  }

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <Zap size={20} className="text-primary" />Timeline operativo
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">Actividad de los últimos 30 días</p>
      </div>

      {/* Stats strip */}
      <div className="px-4 mb-4 grid grid-cols-4 gap-2">
        <StatChip icon="💰" label="Ventas 30d" value={formatCurrencyCompact(stats.totalRev)} />
        <StatChip icon="🛒" label="Transac." value={String(stats.salesCount)} />
        <StatChip icon="✓" label="Completadas" value={String(stats.doneToday)} />
        <StatChip icon="⚡" label="Alertas" value={String(stats.alertCount)} alert={stats.alertCount > 0} />
      </div>

      {/* Legend */}
      <div className="px-4 mb-4 flex flex-wrap gap-2">
        {[
          { color: "bg-emerald-400", label: "Venta" },
          { color: "bg-blue-400",    label: "Tarea completada" },
          { color: "bg-amber-400",   label: "Alerta" },
          { color: "bg-red-400",     label: "Urgente" },
          { color: "bg-purple-400",  label: "Meta" },
        ].map((l) => (
          <div key={l.label} className="flex items-center gap-1.5">
            <div className={cn("w-2 h-2 rounded-full", l.color)} />
            <span className="text-[10px] text-muted-foreground">{l.label}</span>
          </div>
        ))}
      </div>

      {/* Timeline */}
      <div className="px-4 space-y-6">
        {grouped.length === 0 && (
          <div className="flex flex-col items-center py-16 text-center">
            <Zap size={44} className="text-muted-foreground/20 mb-3" />
            <p className="text-sm text-muted-foreground">Sin actividad registrada aún</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Las ventas, tareas y alertas aparecerán aquí</p>
          </div>
        )}

        {grouped.map(([date, dayEvents]) => (
          <div key={date}>
            {/* Date header */}
            <div className="flex items-center gap-3 mb-3">
              <div className={cn(
                "text-xs font-semibold px-3 py-1 rounded-full border",
                date === todayStr
                  ? "bg-primary/10 text-primary border-primary/20"
                  : "bg-secondary text-muted-foreground border-border"
              )}>
                {dateLabel(date)}
              </div>
              <div className="flex-1 h-px bg-border/50" />
              <span className="text-[10px] text-muted-foreground">{dayEvents.length} evento{dayEvents.length > 1 ? "s" : ""}</span>
            </div>

            {/* Events for this day */}
            <div className="relative pl-4">
              {/* Vertical line */}
              <div className="absolute left-0 top-2 bottom-2 w-px bg-border/50" />

              <div className="space-y-2">
                {dayEvents.map((evt) => (
                  <div key={evt.id} className="relative flex items-start gap-3">
                    {/* Dot */}
                    <div className={cn("absolute -left-[1px] top-3 w-2.5 h-2.5 rounded-full border-2 border-background flex-shrink-0 -translate-x-1/2", evt.dotColor)} />

                    {/* Card */}
                    <div className={cn("flex-1 ml-3 border rounded-xl px-3 py-2.5 transition-all", evt.color)}>
                      <div className="flex items-start gap-2">
                        <div className="flex-shrink-0 mt-0.5">{evt.icon}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold leading-tight">{evt.title}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">{evt.sub}</p>
                        </div>
                        {evt.amount !== undefined && (
                          <div className="flex-shrink-0 text-right">
                            <p className="text-xs font-bold text-emerald-400">{formatCurrencyCompact(evt.amount)}</p>
                            {evt.profit !== undefined && (
                              <p className="text-[10px] text-primary">+{formatCurrencyCompact(evt.profit)}</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatChip({ icon, label, value, alert }: { icon: string; label: string; value: string; alert?: boolean }) {
  return (
    <div className={cn("bg-card border rounded-xl px-2 py-2.5 text-center", alert ? "border-amber-500/30" : "border-border")}>
      <p className="text-base">{icon}</p>
      <p className={cn("text-sm font-bold", alert ? "text-amber-400" : "text-foreground")}>{value}</p>
      <p className="text-[9px] text-muted-foreground leading-tight">{label}</p>
    </div>
  );
}
