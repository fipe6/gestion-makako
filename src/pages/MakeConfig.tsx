import { useState, useEffect, useRef } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import {
  loadMakeConfig, saveMakeConfig, loadMakeLogs, clearMakeLogs,
  setPrimaryUrl, sendTestWebhook, triggerMakeWebhook,
  buildCalendarEventPayload, buildRestockAlertPayload, buildSaleNotificationPayload,
  type MakeTool, type MakeConfig, type MakeLog,
} from "@/lib/makeWebhook";
import { cn } from "@/lib/utils";
import {
  Zap, CheckCircle2, XCircle, Clock, Trash2, Send,
  ChevronLeft, ExternalLink, Copy, RefreshCw, Terminal,
} from "lucide-react";
import { toast } from "@/lib/toast";

// ─── Tool definitions ─────────────────────────────────────────

interface ToolDef {
  id: MakeTool;
  label: string;
  description: string;
  icon: string;
  testData: Record<string, unknown>;
  guide: string[];
}

const today = new Date().toISOString().split("T")[0];

const TOOLS: ToolDef[] = [
  {
    id: "create_calendar_event",
    label: "Crear Evento en Calendar",
    description: "La IA crea eventos cuando detecta intención de agendar.",
    icon: "📅",
    testData: buildCalendarEventPayload({
      title: "Prueba — Evento desde Makako OS",
      description: "Evento de prueba generado automáticamente por Makako OS",
      date: today,
      time: "10:00",
      duration_minutes: 30,
      priority: "normal",
      category: "operaciones",
    }),
    guide: [
      "En Make.com → Crear escenario",
      "Primer módulo: Webhooks → Custom webhook → copiar URL",
      "Segundo módulo: Google Calendar → Create an Event",
      "Mapear: summary ← {{1.title}}, start.dateTime ← {{1.data.start_datetime}}",
      "Activar el escenario",
    ],
  },
  {
    id: "create_task_event",
    label: "Crear Tarea en Calendar",
    description: "La IA agenda tareas operativas automáticamente.",
    icon: "✅",
    testData: buildCalendarEventPayload({
      title: "Prueba — Tarea: Contactar proveedor",
      description: "Tarea creada desde el Asistente IA de Makako OS",
      date: today,
      time: "11:00",
      duration_minutes: 30,
      priority: "normal",
      category: "operaciones",
    }),
    guide: [
      "Podés reutilizar el mismo webhook que Crear Evento",
      "El campo {{1.tool}} distingue el tipo de acción",
      "Usar {{1.task}} para el nombre de la tarea",
      "Activar el escenario",
    ],
  },
  {
    id: "restock_alert",
    label: "Alerta de Reposición",
    description: "Notificación cuando la IA detecta stock crítico.",
    icon: "📦",
    testData: buildRestockAlertPayload({
      product_name: "Creatina Dragon Pharma",
      product_id: "test-001",
      current_stock: 2,
      min_stock: 5,
      quantity: 10,
    }),
    guide: [
      "Segundo módulo: Gmail / WhatsApp / Telegram → Send Message",
      "Mensaje: Alerta stock: {{1.product}} — {{1.data.current_stock}} u.",
      "Activar el escenario",
    ],
  },
  {
    id: "sale_notification",
    label: "Notificación de Venta",
    description: "Resumen automático de cada venta registrada.",
    icon: "💰",
    testData: buildSaleNotificationPayload({
      product_name: "Proteína Whey",
      quantity: 2,
      unit_price: 12500,
      total: 25000,
      payment_method: "efectivo",
    }),
    guide: [
      "Segundo módulo: Gmail / WhatsApp → Send Message",
      "Mensaje: Venta: {{1.product}} × {{1.quantity}} = ${{1.data.total}}",
      "Activar el escenario",
    ],
  },
];

// ─── Component ────────────────────────────────────────────────

export default function MakeConfig() {
  usePageTracking("make-config", "Make.com Config");

  const [config, setConfig]         = useState<MakeConfig>(loadMakeConfig);
  const [logs, setLogs]             = useState<MakeLog[]>(loadMakeLogs);
  const [testing, setTesting]       = useState<MakeTool | "primary" | "test" | null>(null);
  const [expanded, setExpanded]     = useState<MakeTool | null>(null);
  const [showGuide, setShowGuide]   = useState<MakeTool | null>(null);
  const [tab, setTab]               = useState<"config" | "logs">("config");
  const [primaryInput, setPrimaryInput] = useState(config.primaryUrl || "");
  const testedOnMount = useRef(false);

  // Auto-fire test on first open if URL is configured
  useEffect(() => {
    if (testedOnMount.current) return;
    testedOnMount.current = true;
    const url = config.primaryUrl;
    if (!url) return;
    fireTest(url, true);
  }, []);

  // Refresh logs after every test
  function refreshLogs() { setLogs(loadMakeLogs()); }

  async function fireTest(url?: string, silent = false) {
    setTesting("test");
    const result = await sendTestWebhook(url);
    refreshLogs();
    if (!silent) {
      if (result.success) {
        toast("✅ Test enviado — verificá Make.com", "success");
      } else {
        toast(`❌ Error: ${result.error?.slice(0, 80)}`, "error");
      }
    }
    setTesting(null);
  }

  async function handleTest(tool: ToolDef) {
    setTesting(tool.id);
    const result = await triggerMakeWebhook(tool.id, tool.testData);
    refreshLogs();
    if (result.success) {
      toast(`✅ ${tool.label} — webhook disparado`, "success");
    } else {
      toast(`❌ Error: ${result.error?.slice(0, 80)}`, "error");
    }
    setTesting(null);
  }

  function handleSavePrimary() {
    const url = primaryInput.trim();
    if (!url) { toast("Pegá la URL del webhook", "error"); return; }
    setPrimaryUrl(url);
    setConfig(loadMakeConfig());
    toast("URL guardada", "success");
  }

  function copyPayload(tool: ToolDef) {
    const sample = {
      source: "Makako OS",
      tool: tool.id,
      task: String(tool.testData.title ?? ""),
      priority: "normal",
      product: String(tool.testData.product_name ?? tool.testData.title ?? ""),
      date: today,
      timestamp: new Date().toISOString(),
      data: tool.testData,
    };
    navigator.clipboard.writeText(JSON.stringify(sample, null, 2));
    toast("Payload copiado", "success");
  }

  const isConfigured = !!(config.primaryUrl);
  const lastLog = logs[0];

  return (
    <div className="pb-24">

      {/* ── Header ── */}
      <div className="px-4 pt-5 pb-4 border-b border-border/50">
        <div className="flex items-center gap-3 mb-3">
          <a href="/integrations" className="w-8 h-8 rounded-xl bg-secondary border border-border flex items-center justify-center">
            <ChevronLeft size={16} className="text-muted-foreground" />
          </a>
          <div className="flex-1">
            <h1 className="text-base font-bold tracking-tight flex items-center gap-2">
              <span className="text-lg">⚡</span> Make.com
            </h1>
            <p className="text-[11px] text-muted-foreground">Webhook → Google Calendar en tiempo real</p>
          </div>
          <a
            href="https://www.make.com/en/login"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-secondary border border-border rounded-xl text-xs text-muted-foreground"
          >
            <ExternalLink size={11} />
            Make
          </a>
        </div>

        {/* Status bar */}
        <div className={cn(
          "flex items-center gap-3 rounded-2xl px-4 py-3 border",
          isConfigured ? "bg-emerald-500/5 border-emerald-500/20" : "bg-card border-border"
        )}>
          <div className={cn("w-2.5 h-2.5 rounded-full flex-shrink-0", isConfigured ? "bg-emerald-400 animate-pulse" : "bg-muted-foreground/30")} />
          <div className="flex-1 min-w-0">
            <p className={cn("text-xs font-bold", isConfigured ? "text-emerald-400" : "text-muted-foreground")}>
              {isConfigured ? "Webhook configurado y activo" : "Sin webhook configurado"}
            </p>
            <p className="text-[10px] text-muted-foreground truncate">
              {isConfigured
                ? config.primaryUrl.replace(/\/[^/]*$/, "/***")
                : "Pegá la URL de tu escenario de Make.com"}
            </p>
          </div>
          {isConfigured && lastLog && (
            <div className={cn(
              "flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold flex-shrink-0",
              lastLog.success ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" : "bg-red-500/10 border-red-500/20 text-red-400"
            )}>
              {lastLog.success ? <CheckCircle2 size={9} /> : <XCircle size={9} />}
              {lastLog.success ? "OK" : "Error"}
            </div>
          )}
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-1 px-4 pt-4 pb-2">
        {(["config", "logs"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "flex-1 py-2 rounded-xl text-xs font-semibold transition-all",
              tab === t ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground border border-border"
            )}
          >
            {t === "config" ? "Configuración"
              : `Debug ${logs.length > 0 ? `(${logs.length})` : ""}`}
          </button>
        ))}
      </div>

      {/* ── TAB: Config ── */}
      {tab === "config" && (
        <div className="px-4 space-y-4 mt-1">

          {/* Primary URL card */}
          <div className={cn(
            "bg-card border rounded-2xl p-4",
            isConfigured ? "border-emerald-500/20" : "border-amber-500/20"
          )}>
            <div className="flex items-center gap-2 mb-3">
              <Zap size={13} className={isConfigured ? "text-emerald-400" : "text-amber-400"} />
              <p className="text-xs font-bold">URL Principal del Webhook</p>
              <span className={cn(
                "ml-auto text-[9px] font-semibold px-1.5 py-0.5 rounded-full border",
                isConfigured
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/20"
              )}>
                {isConfigured ? "Activo" : "Pendiente"}
              </span>
            </div>

            <p className="text-[10px] text-muted-foreground mb-2 leading-relaxed">
              Todos los eventos (tareas, ventas, reposiciones) se envían a esta URL. Make.com los recibe y ejecuta el escenario.
            </p>

            <input
              type="url"
              value={primaryInput}
              onChange={(e) => setPrimaryInput(e.target.value)}
              placeholder="https://hook.eu1.make.com/..."
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-xs placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary font-mono mb-3"
            />

            <div className="flex gap-2">
              <button
                onClick={handleSavePrimary}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs font-bold active:scale-95 transition-all"
              >
                <CheckCircle2 size={12} />
                Guardar URL
              </button>
              <button
                onClick={() => fireTest()}
                disabled={!isConfigured || testing === "test"}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-secondary border border-border rounded-xl text-xs font-semibold text-muted-foreground hover:border-primary/30 disabled:opacity-40 active:scale-95 transition-all"
              >
                {testing === "test"
                  ? <RefreshCw size={12} className="animate-spin" />
                  : <Send size={12} />}
                {testing === "test" ? "Enviando..." : "Probar ahora"}
              </button>
            </div>
          </div>

          {/* How it works */}
          <div className="bg-secondary/40 border border-border rounded-2xl p-4">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-2">Flujo de datos</p>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
              <span className="bg-primary/10 text-primary px-2 py-1 rounded-lg font-semibold">Makako OS</span>
              <span>→</span>
              <span className="bg-secondary border border-border px-2 py-1 rounded-lg">POST JSON</span>
              <span>→</span>
              <span className="bg-purple-500/10 text-purple-400 px-2 py-1 rounded-lg font-semibold">Make.com</span>
              <span>→</span>
              <span className="bg-blue-500/10 text-blue-400 px-2 py-1 rounded-lg font-semibold">Google Calendar</span>
            </div>
          </div>

          {/* Payload structure */}
          <div className="bg-secondary/30 border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Payload que recibe Make.com</p>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify({
                    source: "Makako OS",
                    tool: "create_task_event",
                    task: "Reponer Creatina Dragon Pharma",
                    priority: "high",
                    product: "Creatina Dragon Pharma",
                    date: today,
                    timestamp: new Date().toISOString(),
                    data: {
                      title: "Reponer Creatina Dragon Pharma",
                      start_datetime: new Date().toISOString(),
                      end_datetime: new Date(Date.now() + 1800000).toISOString(),
                      priority: "high",
                      category: "operaciones",
                      app: "Makako OS",
                    }
                  }, null, 2));
                  toast("Copiado", "success");
                }}
                className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
              >
                <Copy size={10} /> Copiar
              </button>
            </div>
            <pre className="text-[10px] text-muted-foreground leading-relaxed overflow-x-auto">{`{
  "source": "Makako OS",
  "tool": "create_task_event",
  "task": "Reponer Creatina Dragon Pharma",
  "priority": "high",
  "product": "Creatina Dragon Pharma",
  "date": "2026-05-17",
  "timestamp": "2026-05-17T...",
  "data": {
    "title": "Reponer Creatina...",
    "start_datetime": "...",
    "end_datetime": "...",
    "priority": "high",
    "category": "operaciones"
  }
}`}</pre>
            <p className="text-[9px] text-muted-foreground/60 mt-2">
              En Make.com: mapear <code className="bg-secondary px-1 rounded">{"{{1.task}}"}</code> → nombre del evento, <code className="bg-secondary px-1 rounded">{"{{1.data.start_datetime}}"}</code> → fecha inicio
            </p>
          </div>

          {/* Per-tool test cards */}
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide px-1">Probar cada tipo de acción</p>
          {TOOLS.map((tool) => {
            const isExpanded = expanded === tool.id;
            const isGuide    = showGuide === tool.id;
            return (
              <div key={tool.id} className="bg-card border border-border rounded-2xl overflow-hidden">
                <button
                  onClick={() => setExpanded(isExpanded ? null : tool.id)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
                >
                  <span className="text-lg flex-shrink-0">{tool.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold">{tool.label}</p>
                    <p className="text-[10px] text-muted-foreground">{tool.description}</p>
                  </div>
                  <span className="text-[10px] text-muted-foreground">{isExpanded ? "▲" : "▼"}</span>
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 space-y-2 border-t border-border/50 pt-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleTest(tool)}
                        disabled={!isConfigured || testing === tool.id}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs font-semibold disabled:opacity-40 active:scale-95 transition-all"
                      >
                        {testing === tool.id
                          ? <RefreshCw size={12} className="animate-spin" />
                          : <Send size={12} />}
                        {testing === tool.id ? "Enviando..." : "Disparar test"}
                      </button>
                      <button
                        onClick={() => copyPayload(tool)}
                        className="flex items-center gap-1.5 px-3 py-2.5 bg-secondary border border-border rounded-xl text-xs text-muted-foreground active:scale-95 transition-all"
                      >
                        <Copy size={12} /> Payload
                      </button>
                    </div>
                    <button
                      onClick={() => setShowGuide(isGuide ? null : tool.id)}
                      className="w-full text-left text-[11px] text-primary font-semibold py-1"
                    >
                      {isGuide ? "▲" : "▼"} Guía Make.com
                    </button>
                    {isGuide && (
                      <div className="bg-secondary/50 border border-border rounded-xl p-3 space-y-1.5">
                        {tool.guide.map((step, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <span className="w-4 h-4 rounded-full bg-primary/20 text-primary text-[9px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                            <p className="text-[11px] text-muted-foreground">{step}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── TAB: Debug Logs ── */}
      {tab === "logs" && (
        <div className="px-4 mt-2 space-y-2">
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Terminal size={13} />
              <span className="font-semibold">Logs en tiempo real</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => { setLogs(loadMakeLogs()); toast("Actualizado", "info"); }}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-secondary border border-border rounded-lg text-[10px] text-muted-foreground"
              >
                <RefreshCw size={10} /> Refrescar
              </button>
              {logs.length > 0 && (
                <button
                  onClick={() => { clearMakeLogs(); setLogs([]); toast("Logs eliminados", "info"); }}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-red-500/10 border border-red-500/20 rounded-lg text-[10px] text-red-400"
                >
                  <Trash2 size={10} /> Limpiar
                </button>
              )}
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Terminal size={32} className="text-muted-foreground/20 mb-3" />
              <p className="text-sm font-semibold text-muted-foreground">Sin logs todavía</p>
              <p className="text-xs text-muted-foreground/60 mt-1">Los webhooks disparados aparecerán aquí con detalle completo</p>
            </div>
          ) : (
            logs.map((log) => (
              <LogCard key={log.id} log={log} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Log card component ───────────────────────────────────────

function LogCard({ log }: { log: MakeLog }) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn(
      "bg-card border rounded-2xl overflow-hidden",
      log.success ? "border-emerald-500/15" : "border-red-500/20"
    )}>
      <button onClick={() => setOpen(!open)} className="w-full flex items-start gap-3 px-4 py-3 text-left">
        {log.success
          ? <CheckCircle2 size={14} className="text-emerald-400 mt-0.5 flex-shrink-0" />
          : <XCircle size={14} className="text-red-400 mt-0.5 flex-shrink-0" />}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold truncate">{log.summary}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
            <span className={cn(
              "px-1.5 py-0.5 rounded text-[9px] font-bold",
              log.success ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
            )}>
              {log.status_code ? `HTTP ${log.status_code}` : log.success ? "OK" : "ERR"}
            </span>
            <span>{log.duration_ms}ms</span>
            <span>·</span>
            <span>{new Date(log.timestamp).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
          </p>
        </div>
        <span className="text-[10px] text-muted-foreground flex-shrink-0">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="border-t border-border/50 px-4 pb-3 pt-2 space-y-2">
          <div className="font-mono text-[9px] text-muted-foreground bg-secondary/50 rounded-xl p-3 break-all">
            <p className="text-[9px] font-bold text-muted-foreground/70 mb-1">URL</p>
            <p>{log.url}</p>
          </div>
          {log.error && (
            <div className="bg-red-500/5 border border-red-500/15 rounded-xl p-3">
              <p className="text-[9px] font-bold text-red-400 mb-1">Error</p>
              <p className="text-[9px] text-red-400/80 font-mono break-all">{log.error}</p>
            </div>
          )}
          {log.response_text && (
            <div className="bg-secondary/30 border border-border rounded-xl p-3">
              <p className="text-[9px] font-bold text-muted-foreground mb-1">Respuesta Make.com</p>
              <p className="text-[9px] text-muted-foreground font-mono break-all">{log.response_text}</p>
            </div>
          )}
          {log.payload && (
            <div className="bg-secondary/20 border border-border rounded-xl p-3">
              <p className="text-[9px] font-bold text-muted-foreground mb-1">Payload enviado</p>
              <pre className="text-[9px] text-muted-foreground/80 overflow-x-auto">{JSON.stringify(log.payload, null, 2).slice(0, 600)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
