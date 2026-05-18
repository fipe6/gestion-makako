import { useState, useMemo } from "react";
import { useStore } from "@/lib/store";
import {
  isWhatsAppConfigured, loadWAMessages, loadWAConfig, saveWAConfig,
  notifyNuevaVenta, notifyStockBajo, notifyStockCritico,
  notifyMetaSemanalBaja, notifyMetaAtrasada, notifyTareaCritica,
  notifyEventoImportante, notifyRecordatorioProveedor, sendResumenDiario,
  getWAStats, buildMessage,
  WA_PRIORITY_EMOJI, WA_PRIORITY_LABEL, WA_TYPE_EMOJI,
  type WAMessage, type WAPriority, type WANotificationType,
} from "@/lib/whatsapp";
import { computeGoalProgress } from "@/lib/types";
import { generateAlerts, getDismissedIds } from "@/lib/automations";
import { cn, formatCurrencyCompact } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  MessageSquare, CheckCircle2, AlertCircle, Clock, Send,
  RefreshCw, Settings, Zap, History, Eye, ChevronDown,
  Lock, ExternalLink, Bell, Loader2, Calendar, Package,
  TrendingDown, Target, Plus, X,
} from "lucide-react";

type Tab = "estado" | "enviar" | "historial" | "config";

const STATUS_STYLES: Record<string, string> = {
  sent:    "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  pending: "text-amber-400  bg-amber-500/10  border-amber-500/20",
  failed:  "text-red-400    bg-red-500/10    border-red-500/20",
  offline: "text-slate-400  bg-slate-500/10  border-slate-500/20",
};
const STATUS_LABELS: Record<string, string> = {
  sent: "Enviado", pending: "Pendiente", failed: "Error", offline: "Sin conexión",
};

export default function WhatsAppNotifs() {
  const { products, movements, sales, goals, tasks } = useStore();
  const [tab, setTab] = useState<Tab>("estado");
  const [messages, setMessages] = useState<WAMessage[]>(() => loadWAMessages());
  const [config, setConfig]     = useState(() => loadWAConfig());
  const [sending, setSending]   = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [previewBody, setPreviewBody] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  // Manual event / proveedor form
  const [showEventForm, setShowEventForm]       = useState(false);
  const [showProveedorForm, setShowProveedorForm] = useState(false);
  const [eventTitle, setEventTitle]     = useState("");
  const [eventTime, setEventTime]       = useState("15:00");
  const [eventNotes, setEventNotes]     = useState("");
  const [proveedorName, setProveedorName] = useState("");
  const [proveedorProducts, setProveedorProducts] = useState("");
  const [proveedorNotes, setProveedorNotes]   = useState("");

  const stats = useMemo(() => getWAStats(messages), [messages]);

  const activeAlerts = useMemo(() => {
    const all = generateAlerts(products, sales, goals, movements);
    const dismissed = getDismissedIds();
    return all.filter((a) => !dismissed.has(a.id));
  }, [products, sales, goals, movements]);

  const criticalTasks = tasks.filter(
    (t) => (t.priority === "critica" || t.priority === "urgente") && t.status === "pendiente"
  );
  const todayStr     = new Date().toISOString().split("T")[0];
  const todaySales   = sales.filter((s) => s.date === todayStr);
  const todayRevenue = todaySales.reduce((s, v) => s + v.totalRevenue, 0);
  const todayProfit  = todaySales.reduce((s, v) => s + v.profit, 0);

  const criticalStock = products.filter((p) => p.stock <= p.minStock);
  const lowStock      = products.filter((p) => p.stock > p.minStock && p.stock <= p.minStock * 2);
  const lateGoals     = goals.filter((g) => g.status === "atrasada" || g.status === "critica");

  // Week sales
  const weekCutoff = new Date(); weekCutoff.setDate(weekCutoff.getDate() - 7);
  const weekSales  = sales.filter((s) => new Date(s.date + "T12:00:00") >= weekCutoff);
  const weekTotal  = weekSales.reduce((s, v) => s + v.totalRevenue, 0);

  function refresh() { setMessages(loadWAMessages()); }

  async function send(key: string, fn: () => Promise<WAMessage | null | undefined>) {
    setSending(key);
    try { await fn(); refresh(); }
    finally { setSending(null); }
  }

  function handleToggle(key: keyof typeof config.notify, value: boolean) {
    const updated = { ...config, notify: { ...config.notify, [key]: value } };
    setConfig(updated);
    saveWAConfig(updated);
  }

  function preview(body: string) { setPreviewBody(body); setShowPreview(true); }

  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "estado",   label: "Estado",   icon: <MessageSquare size={12} /> },
    { id: "enviar",   label: "Enviar",   icon: <Bell size={12} /> },
    { id: "historial",label: "Historial",icon: <History size={12} /> },
    { id: "config",   label: "Config",   icon: <Settings size={12} /> },
  ];

  return (
    <div className="page-transition pb-8">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <MessageSquare size={20} className="text-emerald-400" />WhatsApp Notificaciones
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">Sistema de alertas operativas inteligentes</p>
          </div>
          <button onClick={refresh} className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground transition-colors">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* Connection banner */}
      <div className="px-4 mb-4">
        {isWhatsAppConfigured ? (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <div>
              <p className="text-sm font-semibold text-emerald-400">WhatsApp conectado</p>
              <p className="text-xs text-muted-foreground">Meta Cloud API activa · mensajes reales</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-xs font-bold text-emerald-400">{stats.sent}</p>
              <p className="text-xs text-muted-foreground">enviados</p>
            </div>
          </div>
        ) : (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-3">
            <div className="flex items-start gap-3">
              <Lock size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-amber-400">Pendiente de configuración</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Las notificaciones se guardan en cola. Agregá las credenciales en Replit Secrets para activar.
                </p>
                <a href="https://developers.facebook.com" target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-amber-400 mt-1.5">
                  <ExternalLink size={10} />Meta for Developers →
                </a>
              </div>
            </div>
            <div className="mt-3 bg-black/20 rounded-xl px-3 py-2 font-mono text-[11px] text-muted-foreground space-y-0.5">
              <p>VITE_WA_PHONE_NUMBER_ID=<span className="text-amber-400">pendiente</span></p>
              <p>VITE_WA_ACCESS_TOKEN=<span className="text-amber-400">pendiente</span></p>
              <p>VITE_WA_RECIPIENT_PHONE=<span className="text-amber-400">pendiente</span></p>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="px-4 mb-4">
        <div className="flex bg-secondary rounded-xl p-0.5 border border-border gap-0.5">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn("flex-1 flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-medium transition-all",
                tab === t.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── ESTADO ── */}
      {tab === "estado" && (
        <div className="px-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <StatCard label="Enviados"    value={stats.sent}                color="text-emerald-400" bg="bg-emerald-500/10 border-emerald-500/20" icon={<CheckCircle2 size={15} className="text-emerald-400" />} />
            <StatCard label="Hoy"         value={stats.today}               color="text-blue-400"    bg="bg-blue-500/10 border-blue-500/20"       icon={<Zap size={15} className="text-blue-400" />} />
            <StatCard label="Pendientes"  value={stats.pending+stats.offline} color={stats.pending>0?"text-amber-400":"text-muted-foreground"} bg={stats.pending>0?"bg-amber-500/10 border-amber-500/20":"bg-card border-border"} icon={<Clock size={15} className={stats.pending>0?"text-amber-400":"text-muted-foreground"} />} />
            <StatCard label="Errores"     value={stats.failed}              color={stats.failed>0?"text-red-400":"text-muted-foreground"} bg={stats.failed>0?"bg-red-500/10 border-red-500/20":"bg-card border-border"} icon={<AlertCircle size={15} className={stats.failed>0?"text-red-400":"text-muted-foreground"} />} />
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Alertas detectadas ahora</p>
            <div className="space-y-2">
              <AlertRow emoji="📦" label="Stock crítico / agotado" count={criticalStock.length} />
              <AlertRow emoji="⚠️" label="Stock bajo (próximo a crítico)" count={lowStock.length} />
              <AlertRow emoji="🎯" label="Metas atrasadas" count={lateGoals.length} />
              <AlertRow emoji="✅" label="Tareas críticas pendientes" count={criticalTasks.length} />
              <AlertRow emoji="📉" label="Alertas de ventas" count={activeAlerts.filter((a) => ["ventas_bajas","sin_ventas_recientes"].includes(a.type)).length} />
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Snapshot operativo de hoy</p>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div><p className="text-lg font-bold text-emerald-400">{formatCurrencyCompact(todayRevenue)}</p><p className="text-xs text-muted-foreground">Ventas</p></div>
              <div><p className="text-lg font-bold text-primary">{formatCurrencyCompact(todayProfit)}</p><p className="text-xs text-muted-foreground">Utilidad</p></div>
              <div><p className="text-lg font-bold text-foreground">{todaySales.length}</p><p className="text-xs text-muted-foreground">Transacciones</p></div>
            </div>
            <div className="mt-3 pt-3 border-t border-border/50 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Ventas esta semana</p>
              <p className="text-sm font-bold text-emerald-400">{formatCurrencyCompact(weekTotal)}</p>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Arquitectura futura</p>
            <div className="space-y-2">
              {[
                { emoji: "🤖", label: "Respuestas automáticas desde WhatsApp" },
                { emoji: "💬", label: "Comandos: /ventas, /stock, /metas, /resumen" },
                { emoji: "🧠", label: "Asistente IA integrado al chat" },
                { emoji: "👥", label: "Múltiples destinatarios y roles" },
                { emoji: "📊", label: "Consultas inteligentes por mensaje" },
              ].map((f) => (
                <div key={f.label} className="flex items-center gap-2 opacity-60">
                  <span className="text-sm">{f.emoji}</span>
                  <p className="text-xs text-muted-foreground flex-1">{f.label}</p>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20">Próximamente</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── ENVIAR ── */}
      {tab === "enviar" && (
        <div className="px-4 space-y-3">
          <p className="text-xs text-muted-foreground">Disparadores inteligentes basados en el estado actual del sistema.</p>

          {/* ── Stock crítico ── */}
          {criticalStock.length > 0 && (
            <SectionLabel icon={<Package size={12} />} label="Stock crítico" />
          )}
          {criticalStock.map((p) => (
            <NotifCard key={p.id} emoji="📦"
              priority={p.stock === 0 ? "critica" : "urgente"}
              title={p.stock === 0 ? `${p.name} — AGOTADO` : `Stock crítico: ${p.name}`}
              description={`${p.stock === 0 ? "Sin stock" : `${p.stock} u.`} · mínimo ${p.minStock}`}
              sending={sending === `sc_${p.id}`}
              onSend={() => send(`sc_${p.id}`, () => notifyStockCritico(p.name, p.stock, p.minStock))}
              onPreview={() => preview(buildMessage({
                type: "stock_critico", priority: p.stock === 0 ? "critica" : "urgente",
                title: `Stock crítico: ${p.name}`,
                alert: `${p.name} tiene ${p.stock === 0 ? "stock AGOTADO" : `${p.stock} unidades`}`,
                reason: "Stock bajo el mínimo operativo",
                recommendation: "Ordenar reposición urgente",
              }))}
            />
          ))}

          {/* ── Stock bajo ── */}
          {lowStock.length > 0 && (
            <SectionLabel icon={<Package size={12} />} label="Stock bajo (advertencia temprana)" />
          )}
          {lowStock.map((p) => (
            <NotifCard key={p.id} emoji="⚠️"
              priority="importante"
              title={`Stock bajo: ${p.name}`}
              description={`${p.stock} u. disponibles · mínimo ${p.minStock}`}
              sending={sending === `sb_${p.id}`}
              onSend={() => send(`sb_${p.id}`, () => notifyStockBajo(p.name, p.stock, p.minStock, `stock_bajo:${p.id}:manual`))}
              onPreview={() => preview(buildMessage({
                type: "stock_bajo", priority: "importante",
                title: `Stock bajo: ${p.name}`,
                alert: `${p.name} está por agotarse — quedan ${p.stock} unidades`,
                reason: "Stock cerca del umbral mínimo",
                recommendation: "Iniciar proceso de reposición con el proveedor",
              }))}
            />
          ))}

          {/* ── Metas atrasadas ── */}
          {lateGoals.length > 0 && (
            <SectionLabel icon={<Target size={12} />} label="Metas atrasadas" />
          )}
          {lateGoals.map((g) => {
            const pct = computeGoalProgress(g);
            return (
              <NotifCard key={g.id} emoji="🎯"
                priority={g.status === "critica" ? "critica" : "importante"}
                title={`Meta atrasada: ${g.title}`}
                description={`${pct}% completada · vence ${g.deadline ?? "—"}`}
                sending={sending === `ma_${g.id}`}
                onSend={() => send(`ma_${g.id}`, () => notifyMetaAtrasada(g.title, pct, g.deadline ?? "—", g.id))}
                onPreview={() => preview(buildMessage({
                  type: "meta_atrasada", priority: g.status === "critica" ? "critica" : "importante",
                  title: `Meta atrasada: ${g.title}`,
                  alert: `"${g.title}" está al ${pct}% — vence ${g.deadline ?? "—"}`,
                  reason: "El ritmo de avance no alcanza para cumplir la meta",
                  recommendation: "Revisar plan de acción esta semana",
                }))}
              />
            );
          })}

          {/* ── Meta semanal ── */}
          <SectionLabel icon={<TrendingDown size={12} />} label="Meta semanal de ventas" />
          <NotifCard emoji="📉"
            priority="urgente"
            title="Alerta: vas bajo la meta semanal de ventas"
            description={`Ventas esta semana: ${formatCurrencyCompact(weekTotal)}`}
            sending={sending === "msb"}
            onSend={() => send("msb", () => notifyMetaSemanalBaja(weekTotal, weekTotal * 1.5, 33))}
            onPreview={() => preview(buildMessage({
              type: "meta_semanal_baja", priority: "urgente",
              title: "📉 Vas bajo la meta semanal de ventas",
              alert: `Ventas esta semana: ${formatCurrencyCompact(weekTotal)}`,
              reason: "El ritmo de ventas semanal no alcanza para cumplir la meta mensual",
              recommendation: "Activar estrategia de contenido, stories o contacto directo",
            }))}
          />

          {/* ── Tareas críticas ── */}
          {criticalTasks.length > 0 && (
            <SectionLabel icon={<CheckCircle2 size={12} />} label="Tareas críticas pendientes" />
          )}
          {criticalTasks.slice(0, 3).map((t) => (
            <NotifCard key={t.id} emoji="✅"
              priority="urgente"
              title={`Tarea crítica: ${t.title}`}
              description={`Fecha: ${t.date} · ${t.category}`}
              sending={sending === `tc_${t.id}`}
              onSend={() => send(`tc_${t.id}`, () => notifyTareaCritica(t.title, t.date, t.id))}
              onPreview={() => preview(buildMessage({
                type: "tarea_critica", priority: "urgente",
                title: `Tarea crítica: ${t.title}`,
                alert: `"${t.title}" está sin completar — vence ${t.date}`,
                reason: "Tarea de máxima prioridad pendiente",
                recommendation: "Atender antes de finalizar el día",
              }))}
            />
          ))}

          {/* ── Evento importante ── */}
          <SectionLabel icon={<Calendar size={12} />} label="Evento importante" />
          {!showEventForm ? (
            <button onClick={() => setShowEventForm(true)}
              className="w-full flex items-center gap-2 px-4 py-3 bg-card border border-dashed border-border rounded-2xl text-sm text-muted-foreground hover:border-primary hover:text-primary transition-colors">
              <Plus size={14} />Enviar notificación de evento
            </button>
          ) : (
            <div className="bg-card border border-blue-500/20 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-blue-400 flex items-center gap-1.5"><Calendar size={11} />Evento importante</p>
                <button onClick={() => setShowEventForm(false)}><X size={14} className="text-muted-foreground" /></button>
              </div>
              <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Ej: Grabación de contenido"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
              <input value={eventTime} onChange={(e) => setEventTime(e.target.value)} type="time"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
              <input value={eventNotes} onChange={(e) => setEventNotes(e.target.value)}
                placeholder="Notas adicionales (opcional)"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
              <div className="flex gap-2">
                <button onClick={() => preview(buildMessage({
                  type: "evento_importante", priority: "importante",
                  title: `Evento: ${eventTitle || "—"}`,
                  alert: `Hoy tenés "${eventTitle || "—"}" a las ${eventTime}`,
                  reason: eventNotes || "Evento programado en tu agenda",
                  recommendation: "Preparar todo con anticipación",
                }))}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-secondary border border-border text-xs text-muted-foreground">
                  <Eye size={11} />Vista previa
                </button>
                <button
                  disabled={!eventTitle || sending === "evento"}
                  onClick={() => {
                    if (!eventTitle) return;
                    send("evento", () => notifyEventoImportante({ eventTitle, time: eventTime, notes: eventNotes }))
                      .then(() => { setEventTitle(""); setEventTime("15:00"); setEventNotes(""); setShowEventForm(false); });
                  }}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium disabled:opacity-50">
                  {sending === "evento" ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                  {isWhatsAppConfigured ? "Enviar" : "Guardar"}
                </button>
              </div>
            </div>
          )}

          {/* ── Recordatorio proveedor ── */}
          <SectionLabel icon={<Package size={12} />} label="Recordatorio de proveedor" />
          {!showProveedorForm ? (
            <button onClick={() => setShowProveedorForm(true)}
              className="w-full flex items-center gap-2 px-4 py-3 bg-card border border-dashed border-border rounded-2xl text-sm text-muted-foreground hover:border-amber-500 hover:text-amber-400 transition-colors">
              <Plus size={14} />Enviar recordatorio de reposición
            </button>
          ) : (
            <div className="bg-card border border-amber-500/20 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-amber-400 flex items-center gap-1.5"><Package size={11} />Recordatorio proveedor</p>
                <button onClick={() => setShowProveedorForm(false)}><X size={14} className="text-muted-foreground" /></button>
              </div>
              <input value={proveedorName} onChange={(e) => setProveedorName(e.target.value)}
                placeholder="Nombre del proveedor (opcional)"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
              <input value={proveedorProducts} onChange={(e) => setProveedorProducts(e.target.value)}
                placeholder="Productos a reponer (ej: Creatina, Proteína)"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
              <input value={proveedorNotes} onChange={(e) => setProveedorNotes(e.target.value)}
                placeholder="Notas adicionales (opcional)"
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
              <div className="flex gap-2">
                <button onClick={() => preview(buildMessage({
                  type: "recordatorio_proveedor", priority: "importante",
                  title: "Recordatorio: pedido a proveedor",
                  alert: `Debes hacer el pedido${proveedorName ? ` a ${proveedorName}` : ""} — ${proveedorProducts || "stock general"}`,
                  reason: proveedorNotes || "Stock próximo a agotarse",
                  recommendation: "Contactar al proveedor hoy",
                }))}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-secondary border border-border text-xs text-muted-foreground">
                  <Eye size={11} />Vista previa
                </button>
                <button
                  disabled={sending === "proveedor"}
                  onClick={() => {
                    send("proveedor", () => notifyRecordatorioProveedor({
                      supplier: proveedorName,
                      products: proveedorProducts.split(",").map((s) => s.trim()).filter(Boolean),
                      notes: proveedorNotes,
                    })).then(() => { setProveedorName(""); setProveedorProducts(""); setProveedorNotes(""); setShowProveedorForm(false); });
                  }}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-medium disabled:opacity-50">
                  {sending === "proveedor" ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                  {isWhatsAppConfigured ? "Enviar" : "Guardar"}
                </button>
              </div>
            </div>
          )}

          {/* ── Resumen diario ── */}
          <SectionLabel icon={<Zap size={12} />} label="Resumen del día" />
          <NotifCard emoji="📋"
            priority="informativa"
            title="Resumen diario operativo"
            description={`Ventas hoy: ${formatCurrencyCompact(todayRevenue)} · ${todaySales.length} transacciones · ${activeAlerts.length} alertas activas`}
            sending={sending === "resumen"}
            onSend={() => send("resumen", () => sendResumenDiario({
              totalVentas: todayRevenue, utilidad: todayProfit,
              ventasCount: todaySales.length, alertasActivas: activeAlerts.length,
              tareasPendientes: tasks.filter((t) => t.status === "pendiente").length,
            }))}
            onPreview={() => preview([
              `📋 *Resumen diario*`, ``,
              `💰 Ventas: ${formatCurrencyCompact(todayRevenue)} (${todaySales.length} transacciones)`,
              `📈 Utilidad: ${formatCurrencyCompact(todayProfit)}`,
              `⚡ Alertas activas: ${activeAlerts.length}`,
              `✅ Tareas pendientes: ${tasks.filter((t) => t.status === "pendiente").length}`,
              ``, `— Makako OS 🚀`,
            ].join("\n"))}
          />
        </div>
      )}

      {/* ── HISTORIAL ── */}
      {tab === "historial" && (
        <div className="px-4 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-muted-foreground">{messages.length} mensajes registrados</p>
            <button onClick={refresh} className="text-xs text-primary flex items-center gap-1">
              <RefreshCw size={11} />Actualizar
            </button>
          </div>
          {messages.length === 0 ? (
            <div className="flex flex-col items-center py-14 text-center">
              <History size={40} className="text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">Sin historial de notificaciones</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="bg-card border border-border rounded-xl">
                <button onClick={() => setExpandedId(expandedId === msg.id ? null : msg.id)}
                  className="w-full flex items-start gap-3 px-3 py-3 text-left">
                  <span className="text-base flex-shrink-0 mt-0.5">{WA_TYPE_EMOJI[msg.type]}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-medium truncate">{msg.title}</p>
                      <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full border font-bold flex-shrink-0", STATUS_STYLES[msg.status])}>
                        {STATUS_LABELS[msg.status]}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(msg.sentAt), "dd MMM HH:mm", { locale: es })}
                      </span>
                      <span className="text-xs">·</span>
                      <span className="text-xs">{WA_PRIORITY_EMOJI[msg.priority]} {WA_PRIORITY_LABEL[msg.priority]}</span>
                    </div>
                  </div>
                  <ChevronDown size={14} className={cn("text-muted-foreground flex-shrink-0 mt-0.5 transition-transform", expandedId === msg.id && "rotate-180")} />
                </button>
                {expandedId === msg.id && (
                  <div className="px-3 pb-3 border-t border-border">
                    {msg.body ? (
                      <pre className="text-xs text-muted-foreground mt-2 whitespace-pre-wrap font-sans leading-relaxed bg-secondary rounded-xl px-3 py-2.5">
                        {msg.body}
                      </pre>
                    ) : null}
                    {msg.error && <p className="text-xs text-amber-400 mt-2">{msg.error}</p>}
                    <p className="text-xs text-muted-foreground mt-1">Para: {msg.recipient || "—"}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ── CONFIG ── */}
      {tab === "config" && (
        <div className="px-4 space-y-3">
          <div className="bg-card border border-border rounded-2xl p-4 space-y-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Notificaciones automáticas</p>
            <Toggle label="Nueva venta registrada"    emoji="✅" desc="Notificar cada vez que se registra una venta"    value={config.notify.nuevaVenta}          onChange={(v) => handleToggle("nuevaVenta", v)} />
            <Toggle label="Stock bajo"                emoji="⚠️" desc="Alerta cuando el stock se acerca al mínimo"     value={config.notify.stockBajo}            onChange={(v) => handleToggle("stockBajo", v)} />
            <Toggle label="Stock crítico / agotado"   emoji="📦" desc="Alerta urgente cuando el stock está en crítico" value={config.notify.stockCritico}         onChange={(v) => handleToggle("stockCritico", v)} />
            <Toggle label="Meta semanal baja"         emoji="📉" desc="Alerta si las ventas semanales están atrasadas" value={config.notify.metasSemanalBaja}     onChange={(v) => handleToggle("metasSemanalBaja", v)} />
            <Toggle label="Metas atrasadas"           emoji="🎯" desc="Alerta cuando una meta está significativamente retrasada" value={config.notify.metasAtrasadas} onChange={(v) => handleToggle("metasAtrasadas", v)} />
            <Toggle label="Tareas críticas"           emoji="✅" desc="Alerta cuando hay tareas urgentes sin completar" value={config.notify.tareasCriticas}       onChange={(v) => handleToggle("tareasCriticas", v)} />
            <Toggle label="Eventos importantes"       emoji="📅" desc="Recordatorios de eventos del día"               value={config.notify.eventosImportantes}   onChange={(v) => handleToggle("eventosImportantes", v)} />
            <Toggle label="Recordatorio de proveedor" emoji="📦" desc="Alertas de reposición de stock"                 value={config.notify.recordatorioProveedor} onChange={(v) => handleToggle("recordatorioProveedor", v)} />
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Credenciales</p>
            <div className="space-y-2">
              <Credential name="VITE_WA_PHONE_NUMBER_ID" ok={isWhatsAppConfigured} />
              <Credential name="VITE_WA_ACCESS_TOKEN"    ok={isWhatsAppConfigured} />
              <Credential name="VITE_WA_RECIPIENT_PHONE" ok={isWhatsAppConfigured} />
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Configurar en <strong>Replit Secrets</strong> para activar envíos reales por Meta Cloud API.
            </p>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Estructura para múltiples usuarios</p>
            <div className="space-y-2 opacity-60">
              {[
                { emoji: "👤", label: "Destinatario principal", value: config.defaultRecipient || "Pendiente" },
                { emoji: "👥", label: "Equipo / múltiples números", value: "Próximamente" },
                { emoji: "🔑", label: "Roles y permisos por usuario", value: "Próximamente" },
                { emoji: "📋", label: "Templates personalizados por rol", value: "Próximamente" },
              ].map((f) => (
                <div key={f.label} className="flex items-center gap-2">
                  <span className="text-sm">{f.emoji}</span>
                  <p className="text-xs text-muted-foreground flex-1">{f.label}</p>
                  <span className="text-xs text-primary font-medium">{f.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Preview modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end justify-center" onClick={() => setShowPreview(false)}>
          <div className="w-full max-w-lg bg-card rounded-t-2xl p-5 max-h-[70dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold flex items-center gap-2">
                <Eye size={14} className="text-muted-foreground" />Vista previa — mensaje WhatsApp
              </p>
              <button onClick={() => setShowPreview(false)} className="text-xs text-muted-foreground">Cerrar</button>
            </div>
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-4 py-3">
              <p className="text-xs font-medium text-emerald-400 mb-2 flex items-center gap-1">
                <MessageSquare size={11} />Mensaje simulado (formato real)
              </p>
              <pre className="text-xs text-foreground whitespace-pre-wrap font-sans leading-relaxed">{previewBody}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ label, value, color, bg, icon }: {
  label: string; value: number; color: string; bg: string; icon: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl border p-4", bg)}>
      <div className="flex items-center justify-between mb-2">{icon}<span className={cn("text-2xl font-bold", color)}>{value}</span></div>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function AlertRow({ emoji, label, count }: { emoji: string; label: string; count: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm">{emoji}</span>
      <p className="text-xs text-muted-foreground flex-1">{label}</p>
      <span className={cn("text-xs font-bold", count > 0 ? "text-red-400" : "text-muted-foreground/40")}>{count}</span>
    </div>
  );
}

function SectionLabel({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-1.5 pt-1">
      <span className="text-muted-foreground">{icon}</span>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</p>
    </div>
  );
}

function NotifCard({ emoji, priority, title, description, sending, onSend, onPreview }: {
  emoji: string; priority: WAPriority; title: string; description: string;
  sending: boolean; onSend: () => void; onPreview: () => void;
}) {
  const styles: Record<WAPriority, { border: string; text: string }> = {
    informativa: { border: "border-slate-500/20 bg-slate-500/5",  text: "text-slate-400"  },
    importante:  { border: "border-blue-500/20  bg-blue-500/5",   text: "text-blue-400"   },
    urgente:     { border: "border-amber-500/20 bg-amber-500/5",  text: "text-amber-400"  },
    critica:     { border: "border-red-500/20   bg-red-500/5",    text: "text-red-400"    },
  };
  const s = styles[priority];
  return (
    <div className={cn("rounded-2xl border p-4", s.border)}>
      <div className="flex items-start gap-3">
        <span className="text-lg flex-shrink-0">{emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <p className="text-sm font-semibold">{title}</p>
            <span className={cn("text-xs font-medium flex-shrink-0", s.text)}>
              {WA_PRIORITY_EMOJI[priority]} {WA_PRIORITY_LABEL[priority]}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mb-3">{description}</p>
          <div className="flex gap-2">
            <button onClick={onPreview}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-muted-foreground hover:text-foreground transition-colors">
              <Eye size={11} />Vista previa
            </button>
            <button onClick={onSend} disabled={sending}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium disabled:opacity-50 transition-all active:scale-95">
              {sending ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
              {isWhatsAppConfigured ? "Enviar" : "Guardar en cola"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Toggle({ label, desc, emoji, value, onChange }: {
  label: string; desc: string; emoji: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-base flex-shrink-0">{emoji}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
      <button onClick={() => onChange(!value)} style={{ width: 40, height: 22 }}
        className={cn("rounded-full transition-all flex-shrink-0 relative", value ? "bg-emerald-500" : "bg-secondary border border-border")}>
        <div className={cn("w-4 h-4 rounded-full bg-white absolute top-[3px] transition-all", value ? "left-[19px]" : "left-[3px]")} />
      </button>
    </div>
  );
}

function Credential({ name, ok }: { name: string; ok: boolean }) {
  return (
    <div className="flex items-center gap-2 font-mono text-[11px]">
      <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", ok ? "bg-emerald-400" : "bg-amber-400")} />
      <p className="text-muted-foreground flex-1">{name}</p>
      <span className={cn("font-medium", ok ? "text-emerald-400" : "text-amber-400")}>{ok ? "✓ Activo" : "Pendiente"}</span>
    </div>
  );
}
