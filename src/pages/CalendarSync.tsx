import { useState } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useCalendar } from "@/lib/useCalendar";
import type { TestSyncResult } from "@/lib/useCalendar";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  Calendar, CheckCircle2, AlertCircle, Clock, Zap, RefreshCw,
  LogOut, User, ChevronRight, Plus, RotateCcw, Trash2,
  AlertTriangle, XCircle, Copy, ExternalLink, Shield, Terminal, FlaskConical,
} from "lucide-react";
import type { Task } from "@/lib/types";
import { TASK_CATEGORY_LABELS } from "@/lib/types";
import { getOAuthDiagnostics } from "@/lib/googleCalendar";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const PRIORITY_DOT: Record<string, string> = {
  critica: "bg-red-400", urgente: "bg-amber-400", importante: "bg-blue-400", normal: "bg-slate-500",
};
const PRIORITY_EMOJI: Record<string, string> = {
  critica: "🔴", urgente: "🟠", importante: "🔵", normal: "⚪",
};

export default function CalendarSync() {
  usePageTracking("calendar-sync", "Google Calendar");
  const { tasks, updateTask } = useStore();
  const cal = useCalendar();
  const [activeTab, setActiveTab] = useState<"overview" | "tasks" | "logs" | "setup">("overview");
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [singleError, setSingleError] = useState<string>("");
  const [copied, setCopied] = useState<string>("");

  const diag = getOAuthDiagnostics();
  const deployedDomain = diag.origin.replace(/-00-[a-z0-9]+\.janeway\.replit\.dev.*/, ".replit.app");

  const [testResult, setTestResult] = useState<TestSyncResult | null>(null);
  const [testing, setTesting] = useState(false);

  async function handleTestSync() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await cal.runTestSync();
      setTestResult(result);
    } catch (e) {
      setTestResult({ success: false, error: String(e).replace(/^Error: /, ""), steps: [] });
    } finally {
      setTesting(false);
    }
  }

  const syncedTasks = tasks.filter((t) => t.calendarSynced && t.calendarEventId);
  const pendingTasks = tasks.filter((t) => !t.calendarSynced && t.status !== "cancelada" && t.status !== "completada");
  const criticalPending = pendingTasks.filter((t) => t.priority === "critica" || t.priority === "urgente");

  function copyToClipboard(text: string, key: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(""), 2000);
    });
  }

  async function handleSyncAll() {
    if (cal.status !== "connected") return;
    try {
      await cal.syncAllTasks(tasks, async (taskId, eventId, ok) => {
        await updateTask(taskId, { calendarEventId: ok ? eventId : "", calendarSynced: ok });
      });
    } catch { /* error stored in cal.error */ }
  }

  async function handleSyncOne(task: Task) {
    if (cal.status !== "connected") return;
    setSyncingId(task.id);
    setSingleError("");
    try {
      if (task.calendarSynced && task.calendarEventId) {
        await cal.resyncTask(task);
        await updateTask(task.id, { calendarSynced: true });
      } else {
        const { eventId } = await cal.syncTask(task);
        await updateTask(task.id, { calendarEventId: eventId, calendarSynced: true });
      }
    } catch (err) {
      setSingleError(`No se pudo sincronizar: ${String(err).replace(/^Error: /, "").slice(0, 120)}`);
    } finally {
      setSyncingId(null);
    }
  }

  async function handleRemoveSync(task: Task) {
    if (!task.calendarEventId) {
      await updateTask(task.id, { calendarSynced: false, calendarEventId: "" });
      return;
    }
    try { await cal.removeTaskEvent(task); } catch { /* ignore */ }
    await updateTask(task.id, { calendarSynced: false, calendarEventId: "" });
  }

  const TABS = [
    { id: "overview", label: "Estado" },
    { id: "tasks", label: "Tareas" },
    { id: "logs", label: "Historial" },
    { id: "setup", label: "⚙️ Config" },
  ] as const;

  const progressLabel = cal.syncProgress
    ? `${cal.syncProgress.done}/${cal.syncProgress.total}...`
    : "Sincronizar todo";

  return (
    <div className="page-transition pb-8">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Calendar size={20} className="text-blue-400" />
              Google Calendar
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Sincronización directa de tareas y eventos</p>
          </div>
          {cal.status === "connected" && (
            <button
              onClick={handleSyncAll}
              disabled={cal.syncing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium disabled:opacity-50 transition-all active:scale-95"
            >
              <RefreshCw size={13} className={cal.syncing ? "animate-spin" : ""} />
              {cal.syncing ? progressLabel : "Sincronizar todo"}
            </button>
          )}
        </div>
      </div>

      {/* ── Token expired banner ── */}
      {cal.tokenExpired && (
        <div className="mx-4 mb-3 flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-amber-400">Sesión de Google expirada</p>
            <p className="text-xs text-muted-foreground mt-0.5">El token de acceso venció (duran 1 hora). Reconectá para seguir sincronizando.</p>
          </div>
        </div>
      )}

      {/* ── Auth error banner — shows exact Google error ── */}
      {cal.error && (
        <div className="mx-4 mb-3 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
          <div className="flex items-start gap-2">
            <XCircle size={15} className="text-red-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-red-400">Error de autenticación</p>
              <p className="text-xs text-muted-foreground mt-0.5 break-words">{cal.error}</p>
            </div>
          </div>
          {/* If it looks like an origin/config error, show shortcut to setup tab */}
          {(cal.error.toLowerCase().includes("origin") ||
            cal.error.toLowerCase().includes("authorized") ||
            cal.error.toLowerCase().includes("cloud console") ||
            cal.error.toLowerCase().includes("unknown")) && (
            <button
              onClick={() => setActiveTab("setup")}
              className="mt-2 w-full text-xs text-amber-400 border border-amber-500/30 rounded-lg py-1.5 bg-amber-500/10 font-medium"
            >
              Ver guía de configuración →
            </button>
          )}
        </div>
      )}

      {/* ── Single task error ── */}
      {singleError && (
        <div className="mx-4 mb-3 flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
          <XCircle size={15} className="text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground break-words flex-1">{singleError}</p>
          <button onClick={() => setSingleError("")} className="text-muted-foreground hover:text-foreground flex-shrink-0">
            <XCircle size={13} />
          </button>
        </div>
      )}

      {/* ── Progress bar ── */}
      {cal.syncing && cal.syncProgress && cal.syncProgress.total > 0 && (
        <div className="mx-4 mb-3">
          <div className="w-full bg-secondary rounded-full h-1.5">
            <div
              className="bg-blue-400 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${Math.round((cal.syncProgress.done / cal.syncProgress.total) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">{cal.syncProgress.done} de {cal.syncProgress.total} tareas procesadas</p>
        </div>
      )}

      {/* ── Connection card ── */}
      <div className="px-4 mb-4">
        {cal.status === "connected" && cal.session ? (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              {cal.session.userPicture ? (
                <img src={cal.session.userPicture} alt="" className="w-10 h-10 rounded-full border-2 border-emerald-500/30" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <User size={18} className="text-emerald-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <p className="text-sm font-semibold text-emerald-400">Conectado</p>
                </div>
                <p className="text-xs text-muted-foreground truncate">{cal.session.userEmail}</p>
                <p className="text-xs text-muted-foreground/50 mt-0.5">
                  Válido hasta las {new Date(cal.session.expiresAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              <button onClick={cal.disconnect} className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-red-400 transition-colors" title="Desconectar">
                <LogOut size={14} />
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={cal.connect}
            disabled={cal.status === "loading"}
            className="w-full flex items-center justify-center gap-3 bg-card border border-border rounded-2xl p-5 hover:border-blue-500/40 transition-all active:scale-[0.98] disabled:opacity-60"
          >
            {cal.status === "loading" ? (
              <RefreshCw size={20} className="animate-spin text-blue-400" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                <Calendar size={18} className="text-blue-400" />
              </div>
            )}
            <div className="text-left">
              <p className="text-sm font-semibold">
                {cal.status === "loading" ? "Conectando..." : cal.tokenExpired ? "Reconectar Google Calendar" : "Conectar Google Calendar"}
              </p>
              <p className="text-xs text-muted-foreground">
                {cal.tokenExpired ? "Tu sesión expiró — conectá de nuevo" : "Sincronización directa de tareas"}
              </p>
            </div>
            {cal.status !== "loading" && <ChevronRight size={16} className="ml-auto text-muted-foreground" />}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="px-4 mb-4">
        <div className="flex gap-1 bg-secondary rounded-xl p-0.5 border border-border overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={cn("flex-1 min-w-0 py-2 px-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap",
                activeTab === t.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ─────── OVERVIEW ─────── */}
      {activeTab === "overview" && (
        <div className="px-4 space-y-3">
          {cal.lastSyncResult && !cal.syncing && (
            <div className={cn("border rounded-xl px-4 py-3",
              cal.lastSyncResult.failed > 0 ? "bg-amber-500/10 border-amber-500/20" : "bg-blue-500/10 border-blue-500/20"
            )}>
              <p className={cn("text-xs font-semibold mb-1", cal.lastSyncResult.failed > 0 ? "text-amber-400" : "text-blue-400")}>
                Último resultado de sincronización
              </p>
              <div className="flex gap-4 flex-wrap">
                {cal.lastSyncResult.created > 0 && <span className="text-xs text-emerald-400">✓ {cal.lastSyncResult.created} creados</span>}
                {cal.lastSyncResult.updated > 0 && <span className="text-xs text-blue-400">↻ {cal.lastSyncResult.updated} actualizados</span>}
                {cal.lastSyncResult.failed > 0 && <span className="text-xs text-red-400">✗ {cal.lastSyncResult.failed} fallidos</span>}
                {cal.lastSyncResult.created === 0 && cal.lastSyncResult.updated === 0 && cal.lastSyncResult.failed === 0 && (
                  <span className="text-xs text-muted-foreground">Nada por sincronizar</span>
                )}
              </div>
              {cal.lastSyncResult.errors.slice(0, 3).map((e, i) => (
                <p key={i} className="text-xs text-red-400/70 truncate mt-1">• {e}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <KpiCard label="Sincronizados" value={syncedTasks.length} color="text-emerald-400"
              bg="bg-emerald-500/10 border-emerald-500/20" icon={<CheckCircle2 size={16} className="text-emerald-400" />} />
            <KpiCard label="Pendientes" value={pendingTasks.length}
              color={pendingTasks.length > 0 ? "text-amber-400" : "text-muted-foreground"}
              bg={pendingTasks.length > 0 ? "bg-amber-500/10 border-amber-500/20" : "bg-card border-border"}
              icon={<Clock size={16} className={pendingTasks.length > 0 ? "text-amber-400" : "text-muted-foreground"} />} />
            <KpiCard label="Críticas sin sync" value={criticalPending.length}
              color={criticalPending.length > 0 ? "text-red-400" : "text-muted-foreground"}
              bg={criticalPending.length > 0 ? "bg-red-500/10 border-red-500/20" : "bg-card border-border"}
              icon={<AlertCircle size={16} className={criticalPending.length > 0 ? "text-red-400" : "text-muted-foreground"} />} />
            <KpiCard label="Eventos creados" value={cal.syncLogs.filter((l) => l.success).length}
              color="text-blue-400" bg="bg-blue-500/10 border-blue-500/20"
              icon={<Zap size={16} className="text-blue-400" />} />
          </div>

          {criticalPending.length > 0 && cal.status === "connected" && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4">
              <div className="flex items-start gap-2 mb-3">
                <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-400">Tareas críticas sin sincronizar</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{criticalPending.length} tarea(s) urgente(s) no están en tu calendario</p>
                </div>
              </div>
              <button onClick={handleSyncAll} disabled={cal.syncing}
                className="w-full py-2 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-semibold disabled:opacity-50">
                {cal.syncing ? `Sincronizando (${cal.syncProgress?.done ?? 0}/${cal.syncProgress?.total ?? "?"})` : "Sincronizar ahora"}
              </button>
            </div>
          )}

          {cal.status !== "connected" && !cal.syncing && (
            <div className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-center gap-3 mb-3">
                <Shield size={18} className="text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium">{cal.tokenExpired ? "Sesión expirada" : "No conectado"}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {cal.tokenExpired ? "Reconectá para sincronizar." : "Conectá tu cuenta de Google para sincronizar tareas."}
                  </p>
                </div>
              </div>
              <button onClick={() => setActiveTab("setup")} className="w-full text-xs text-primary flex items-center justify-center gap-1">
                Ver guía de configuración <ChevronRight size={11} />
              </button>
            </div>
          )}

          <div className="bg-card border border-border rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Cómo funciona</p>
            <InfoRow icon="🔴" text="Tareas críticas → prioridad máxima en Calendar (rojo)" />
            <InfoRow icon="🟠" text="Tareas urgentes → alta prioridad (naranja)" />
            <InfoRow icon="🔵" text="Tareas importantes → media prioridad (azul)" />
            <InfoRow icon="⏱️" text="Tiempo estimado de la tarea = duración del evento" />
            <InfoRow icon="🕐" text="Token OAuth dura 1 hora — reconectá cuando expire" />
          </div>
        </div>
      )}

      {/* ─────── TASKS ─────── */}
      {activeTab === "tasks" && (
        <div className="px-4 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-muted-foreground">{tasks.length} tareas en total</p>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-emerald-400" /><span className="text-xs text-muted-foreground">sync</span>
              <div className="w-2 h-2 rounded-full bg-amber-400 ml-2" /><span className="text-xs text-muted-foreground">pendiente</span>
            </div>
          </div>
          {tasks.length === 0 ? (
            <EmptyState icon={<Calendar size={40} className="text-muted-foreground/30" />} text="No hay tareas creadas aún" />
          ) : tasks.map((task) => (
            <TaskSyncRow
              key={task.id} task={task}
              connected={cal.status === "connected"}
              syncing={syncingId === task.id}
              onSync={() => handleSyncOne(task)}
              onRemove={() => handleRemoveSync(task)}
            />
          ))}
        </div>
      )}

      {/* ─────── LOGS ─────── */}
      {activeTab === "logs" && (
        <div className="px-4 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-muted-foreground">{cal.syncLogs.length} registros</p>
            <button onClick={cal.refreshLogs} className="text-xs text-primary flex items-center gap-1">
              <RefreshCw size={11} />Actualizar
            </button>
          </div>
          {cal.syncLogs.length === 0 ? (
            <EmptyState icon={<Clock size={40} className="text-muted-foreground/30" />} text="Sin historial de sincronización" />
          ) : cal.syncLogs.map((log, i) => (
            <div key={i} className={cn("flex items-start gap-3 rounded-xl border px-3 py-2.5",
              log.success ? "bg-card border-border" : "bg-red-500/5 border-red-500/20"
            )}>
              <div className={cn("w-2 h-2 rounded-full mt-1.5 flex-shrink-0", log.success ? "bg-emerald-400" : "bg-red-400")} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{log.taskTitle}</p>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className={cn("text-xs", log.success ? "text-emerald-400" : "text-red-400")}>
                    {log.action === "created" ? "Creado" : log.action === "updated" ? "Actualizado" : "Eliminado"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(log.timestamp), "dd MMM HH:mm", { locale: es })}
                  </span>
                </div>
                {log.error && <p className="text-xs text-red-400/70 mt-0.5 line-clamp-2">{log.error}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─────── SETUP / DIAGNÓSTICO ─────── */}
      {activeTab === "setup" && (
        <div className="px-4 space-y-4">

          {/* Diagnóstico actual */}
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <Terminal size={14} className="text-primary" />
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Diagnóstico actual</p>
            </div>
            <div className="space-y-2">
              <DiagRow
                label="CLIENT_ID"
                ok={diag.clientIdSet && diag.clientIdValid}
                value={diag.clientIdSet ? (diag.clientIdValid ? "Configurado ✓" : "Formato inválido (debe terminar en .apps.googleusercontent.com)") : "No configurado — agregar VITE_GOOGLE_CLIENT_ID"}
              />
              <DiagRow label="Origin actual (dev)" ok={null} value={diag.origin} copyKey="dev" copied={copied} onCopy={() => copyToClipboard(diag.origin, "dev")} />
              <DiagRow label="Dominio publicado" ok={null} value={deployedDomain} copyKey="prod" copied={copied} onCopy={() => copyToClipboard(deployedDomain, "prod")} />
              <DiagRow label="Scopes solicitados" ok={true} value="calendar.events (crear/editar eventos)" />
            </div>
          </div>

          {/* Pasos para configurar */}
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-4">
              <Shield size={14} className="text-amber-400" />
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pasos en Google Cloud Console</p>
            </div>

            <SetupStep step={1} title="Ir a Google Cloud Console">
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-400 underline"
              >
                console.cloud.google.com/apis/credentials <ExternalLink size={10} />
              </a>
            </SetupStep>

            <SetupStep step={2} title='Abrir el OAuth 2.0 Client ID del proyecto'>
              <p className="text-xs text-muted-foreground">Clic en el cliente OAuth que corresponde a Makako OS.</p>
            </SetupStep>

            <SetupStep step={3} title="Authorized JavaScript origins — agregar AMBOS dominios">
              <p className="text-xs text-muted-foreground mb-2">Agregá las dos URLs exactas (sin barra final):</p>
              <CopyBlock label="Dev (Replit editor)" value={diag.origin} copyKey="step3a" copied={copied} onCopy={() => copyToClipboard(diag.origin, "step3a")} />
              <CopyBlock label="Publicado (.replit.app)" value={deployedDomain} copyKey="step3b" copied={copied} onCopy={() => copyToClipboard(deployedDomain, "step3b")} />
              <p className="text-xs text-amber-400/80 mt-2">⚠️ NO agregar redirect URIs — este flujo usa popup (implícito), no redirect.</p>
            </SetupStep>

            <SetupStep step={4} title="Google Calendar API habilitada">
              <a
                href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-400 underline"
              >
                Habilitar Google Calendar API <ExternalLink size={10} />
              </a>
            </SetupStep>

            <SetupStep step={5} title="OAuth Consent Screen">
              <p className="text-xs text-muted-foreground">
                En <span className="text-foreground">APIs &amp; Services → OAuth consent screen</span>:
              </p>
              <ul className="text-xs text-muted-foreground mt-1 space-y-1 list-disc ml-4">
                <li>User Type: <span className="text-foreground">External</span></li>
                <li>Status: <span className="text-foreground">In production</span> (o agregarte como Test user)</li>
                <li>Scopes: <span className="text-foreground">calendar.events</span> agregado</li>
              </ul>
            </SetupStep>

            <SetupStep step={6} title="Guardar y esperar ~5 minutos" last>
              <p className="text-xs text-muted-foreground">Los cambios de Google Cloud pueden tardar hasta 5 minutos en propagarse. Luego recargá la app y conectá.</p>
            </SetupStep>
          </div>

          {/* Error code reference */}
          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Referencia de errores comunes</p>
            <div className="space-y-2">
              <ErrorRef code="type: unknown" fix='Origin no en la lista → Step 3 arriba' />
              <ErrorRef code="popup_failed_to_open" fix="Popup bloqueado → permitir popups en el navegador para este sitio" />
              <ErrorRef code="popup_closed" fix="Usuario cerró la ventana → intentar de nuevo" />
              <ErrorRef code="access_denied" fix="Cuenta no en test users (si consent screen en Testing mode)" />
              <ErrorRef code="idpiframe_initialization_failed" fix="Origin no autorizado → Step 3 arriba" />
              <ErrorRef code="400 redirect_uri_mismatch" fix="No agregar redirect URIs — solo Authorized JavaScript Origins" />
            </div>
          </div>

          {/* ── Test Sync ── */}
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <FlaskConical size={14} className="text-primary" />
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Probar sincronización directa</p>
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Crea un evento de prueba "🧪 Test Makako OS" en tu Google Calendar ahora mismo.
              Si aparece en tu calendario → la integración funciona.
              Si falla → el error exacto aparece abajo.
            </p>
            <button
              onClick={handleTestSync}
              disabled={testing || cal.status !== "connected"}
              className={cn(
                "w-full py-2.5 rounded-xl border text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2",
                testResult?.success ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : testResult && !testResult.success ? "bg-red-500/10 border-red-500/30 text-red-400"
                  : "bg-primary/10 border-primary/20 text-primary"
              )}
            >
              {testing
                ? <><RefreshCw size={14} className="animate-spin" />Probando...</>
                : testResult?.success
                  ? <><CheckCircle2 size={14} />Funcionó — probar de nuevo</>
                  : testResult
                    ? <><AlertCircle size={14} />Falló — probar de nuevo</>
                    : <><FlaskConical size={14} />{cal.status !== "connected" ? "Conectate primero" : "Probar Calendar ahora"}</>
              }
            </button>

            {/* Test results */}
            {testResult && (
              <div className={cn("mt-3 rounded-xl border p-3", testResult.success ? "bg-emerald-500/5 border-emerald-500/20" : "bg-red-500/5 border-red-500/20")}>
                <p className={cn("text-xs font-semibold mb-2", testResult.success ? "text-emerald-400" : "text-red-400")}>
                  {testResult.success ? "✅ Evento creado en Google Calendar" : "❌ La sincronización falló"}
                </p>
                {testResult.eventId && (
                  <p className="text-xs text-muted-foreground mb-2">Event ID: <span className="font-mono text-foreground text-[10px]">{testResult.eventId}</span></p>
                )}
                {testResult.steps.length > 0 && (
                  <div className="space-y-1.5">
                    {testResult.steps.map((s, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className={cn("text-xs flex-shrink-0 mt-0.5", s.ok ? "text-emerald-400" : "text-red-400")}>
                          {s.ok ? "✓" : "✗"}
                        </span>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs font-medium">{s.step}</span>
                          <span className="text-xs text-muted-foreground ml-1">— {s.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {testResult.error && !testResult.steps.some(s => !s.ok) && (
                  <p className="text-xs text-red-400 mt-1 break-words">{testResult.error}</p>
                )}
                {testResult.success && (
                  <p className="text-xs text-emerald-400/80 mt-2">📱 Revisá tu Google Calendar — el evento "🧪 Test Makako OS" debería aparecer hoy.</p>
                )}
              </div>
            )}
          </div>

          {/* Retry connect button */}
          <button
            onClick={() => { setActiveTab("overview"); cal.connect(); }}
            disabled={cal.status === "loading"}
            className="w-full py-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm font-semibold disabled:opacity-50 transition-all active:scale-[0.98]"
          >
            {cal.status === "loading" ? <><RefreshCw size={14} className="inline animate-spin mr-2" />Conectando...</> : "Reconectar Google Calendar"}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────

function KpiCard({ label, value, color, bg, icon }: {
  label: string; value: number; color: string; bg: string; icon: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl border p-4", bg)}>
      <div className="flex items-center justify-between mb-2">{icon}<span className={cn("text-2xl font-bold", color)}>{value}</span></div>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function TaskSyncRow({ task, connected, syncing, onSync, onRemove }: {
  task: Task; connected: boolean; syncing: boolean; onSync: () => void; onRemove: () => void;
}) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border px-3 py-3",
      task.calendarSynced ? "bg-card border-border" : "bg-secondary/50 border-border"
    )}>
      <div className={cn("w-2 h-2 rounded-full flex-shrink-0", PRIORITY_DOT[task.priority] ?? "bg-slate-500")} />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium truncate">{PRIORITY_EMOJI[task.priority]} {task.title}</p>
        <p className="text-xs text-muted-foreground">{TASK_CATEGORY_LABELS[task.category]} · {task.date}{task.time && ` · ${task.time}`}</p>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {task.calendarSynced ? (
          <>
            <span className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle2 size={11} />sync</span>
            <button onClick={onSync} disabled={!connected || syncing}
              className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 disabled:opacity-40 hover:bg-blue-500/20 transition-colors" title="Actualizar en Calendar">
              {syncing ? <RefreshCw size={12} className="animate-spin" /> : <RotateCcw size={12} />}
            </button>
            <button onClick={onRemove} className="p-1.5 rounded-lg bg-secondary text-muted-foreground hover:text-red-400 transition-colors" title="Quitar del Calendar">
              <Trash2 size={12} />
            </button>
          </>
        ) : (
          <button onClick={onSync} disabled={!connected || syncing}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium disabled:opacity-40 transition-all active:scale-95">
            {syncing ? <RefreshCw size={11} className="animate-spin" /> : <Plus size={11} />}Sincronizar
          </button>
        )}
      </div>
    </div>
  );
}

function InfoRow({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-sm flex-shrink-0">{icon}</span>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

function DiagRow({ label, ok, value, copyKey, copied, onCopy }: {
  label: string; ok: boolean | null; value: string; copyKey?: string; copied?: string; onCopy?: () => void;
}) {
  return (
    <div className="flex items-start gap-2 py-1 border-b border-border/40 last:border-0">
      <div className="w-24 flex-shrink-0">
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <div className="flex-1 flex items-center gap-2 min-w-0">
        {ok === true && <CheckCircle2 size={11} className="text-emerald-400 flex-shrink-0" />}
        {ok === false && <XCircle size={11} className="text-red-400 flex-shrink-0" />}
        <span className={cn("text-xs font-mono break-all", ok === false ? "text-red-400" : ok === true ? "text-emerald-400" : "text-foreground")}>
          {value}
        </span>
        {onCopy && (
          <button onClick={onCopy} className="ml-auto flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors">
            {copied === copyKey ? <CheckCircle2 size={11} className="text-emerald-400" /> : <Copy size={11} />}
          </button>
        )}
      </div>
    </div>
  );
}

function CopyBlock({ label, value, copyKey, copied, onCopy }: {
  label: string; value: string; copyKey: string; copied: string; onCopy: () => void;
}) {
  return (
    <div className="mt-1.5 bg-secondary rounded-xl px-3 py-2 flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xs font-mono text-foreground break-all">{value}</p>
      </div>
      <button onClick={onCopy} className="flex-shrink-0 p-1.5 rounded-lg bg-card border border-border text-muted-foreground hover:text-foreground transition-colors">
        {copied === copyKey ? <CheckCircle2 size={12} className="text-emerald-400" /> : <Copy size={12} />}
      </button>
    </div>
  );
}

function SetupStep({ step, title, children, last }: {
  step: number; title: string; children: React.ReactNode; last?: boolean;
}) {
  return (
    <div className="flex gap-3 mb-4">
      <div className="flex flex-col items-center">
        <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0">
          {step}
        </div>
        {!last && <div className="w-px flex-1 bg-border mt-1 min-h-[1rem]" />}
      </div>
      <div className="flex-1 pb-2">
        <p className="text-sm font-semibold mb-1">{title}</p>
        {children}
      </div>
    </div>
  );
}

function ErrorRef({ code, fix }: { code: string; fix: string }) {
  return (
    <div className="text-xs border-l-2 border-red-500/30 pl-2">
      <span className="font-mono text-red-400">{code}</span>
      <span className="text-muted-foreground"> → {fix}</span>
    </div>
  );
}

function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      {icon}
      <p className="text-sm text-muted-foreground mt-3">{text}</p>
    </div>
  );
}
