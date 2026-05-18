import { useState } from "react";
import { Calendar, CheckCircle2, RefreshCw, Plus, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCalendar } from "@/lib/useCalendar";
import type { Task } from "@/lib/types";

interface Props {
  task: Task;
  onUpdate: (eventId: string, synced: boolean) => Promise<void>;
  compact?: boolean;
}

export default function CalendarSyncButton({ task, onUpdate, compact = false }: Props) {
  const cal = useCalendar();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  if (cal.status !== "connected") return null;

  async function handleClick() {
    setLoading(true);
    setErr("");
    try {
      if (task.calendarSynced && task.calendarEventId) {
        await cal.resyncTask(task);
        await onUpdate(task.calendarEventId, true);
      } else {
        const { eventId } = await cal.syncTask(task);
        await onUpdate(eventId, true);
      }
    } catch (e) {
      // Surface the error — never swallow silently
      const msg = String(e).replace(/^Error: /, "").slice(0, 100);
      setErr(msg);
      console.error("[CalendarSyncButton] sync failed:", msg);
    } finally {
      setLoading(false);
    }
  }

  if (compact) {
    return (
      <div className="relative">
        <button
          onClick={handleClick}
          disabled={loading}
          title={err || (task.calendarSynced ? "Actualizar en Calendar" : "Agregar a Calendar")}
          className={cn(
            "p-1.5 rounded-lg transition-all active:scale-90 disabled:opacity-40",
            err ? "bg-red-500/10 text-red-400"
              : task.calendarSynced ? "bg-emerald-500/10 text-emerald-400"
              : "bg-blue-500/10 text-blue-400"
          )}
        >
          {loading ? <RefreshCw size={13} className="animate-spin" />
            : err ? <AlertCircle size={13} />
            : task.calendarSynced ? <CheckCircle2 size={13} />
            : <Calendar size={13} />}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <button
        onClick={handleClick}
        disabled={loading}
        className={cn(
          "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all active:scale-95 disabled:opacity-40",
          err ? "bg-red-500/10 border-red-500/20 text-red-400"
            : task.calendarSynced ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
            : "bg-blue-500/10 border-blue-500/20 text-blue-400"
        )}
      >
        {loading ? <RefreshCw size={12} className="animate-spin" />
          : err ? <AlertCircle size={12} />
          : task.calendarSynced ? <CheckCircle2 size={12} />
          : <Plus size={12} />}
        {loading ? "Sincronizando..." : err ? "Error — reintentar" : task.calendarSynced ? "Sincronizado" : "Agregar al Calendar"}
      </button>
      {err && <p className="text-xs text-red-400/80 leading-snug">{err}</p>}
    </div>
  );
}
