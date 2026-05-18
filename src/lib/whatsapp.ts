// ─────────────────────────────────────────────────────────────────────────────
// WhatsApp Cloud API Service — Makako OS
//
// Credentials (set in Replit Secrets):
//   VITE_WA_PHONE_NUMBER_ID  — sender phone number ID
//   VITE_WA_ACCESS_TOKEN     — permanent or temporary access token
//   VITE_WA_RECIPIENT_PHONE  — default recipient (international, no '+')
//
// Offline mode: when credentials are absent messages are queued in localStorage.
// Architecture is ready for: multiple recipients, AI assistant, webhooks, commands.
// ─────────────────────────────────────────────────────────────────────────────

const WA_API_VERSION = "v19.0";
const WA_BASE = `https://graph.facebook.com/${WA_API_VERSION}`;

const PHONE_ID   = import.meta.env.VITE_WA_PHONE_NUMBER_ID  as string | undefined;
const TOKEN      = import.meta.env.VITE_WA_ACCESS_TOKEN      as string | undefined;
const DEFAULT_TO = import.meta.env.VITE_WA_RECIPIENT_PHONE   as string | undefined;

export const isWhatsAppConfigured = Boolean(PHONE_ID && TOKEN && DEFAULT_TO);

// ── Types ─────────────────────────────────────────────────────────────────────

export type WAPriority = "informativa" | "importante" | "urgente" | "critica";
export type WAStatus   = "sent" | "pending" | "failed" | "offline";

export type WANotificationType =
  | "nueva_venta"
  | "stock_critico"
  | "stock_bajo"
  | "ventas_bajas"
  | "meta_semanal_baja"
  | "meta_atrasada"
  | "tarea_critica"
  | "evento_importante"
  | "recordatorio_proveedor"
  | "automatizacion"
  | "resumen_diario"
  | "resumen_semanal"
  | "manual";

export interface WAMessage {
  id: string;
  type: WANotificationType;
  priority: WAPriority;
  title: string;
  body: string;
  sentAt: string;
  status: WAStatus;
  error?: string;
  sourceId?: string;
  sourceType?: string;
  recipient: string;
}

export interface WAConfig {
  enabled: boolean;
  defaultRecipient: string;
  thresholds: {
    salesDropPercent: number;
    criticalStockDays: number;
    goalBehindPercent: number;
  };
  notify: {
    nuevaVenta: boolean;
    stockBajo: boolean;
    stockCritico: boolean;
    ventasBajas: boolean;
    metasSemanalBaja: boolean;
    metasAtrasadas: boolean;
    tareasCriticas: boolean;
    eventosImportantes: boolean;
    recordatorioProveedor: boolean;
    resumenDiario: boolean;
    resumenDiarioHour: number;
  };
}

const DEFAULT_CONFIG: WAConfig = {
  enabled: isWhatsAppConfigured,
  defaultRecipient: DEFAULT_TO ?? "",
  thresholds: {
    salesDropPercent: 30,
    criticalStockDays: 7,
    goalBehindPercent: 20,
  },
  notify: {
    nuevaVenta: true,
    stockBajo: true,
    stockCritico: true,
    ventasBajas: true,
    metasSemanalBaja: true,
    metasAtrasadas: true,
    tareasCriticas: true,
    eventosImportantes: true,
    recordatorioProveedor: true,
    resumenDiario: false,
    resumenDiarioHour: 9,
  },
};

const MSG_KEY    = "makako-wa-messages-v1";
const CONFIG_KEY = "makako-wa-config-v1";
const SENT_KEYS  = "makako-wa-sent-keys-v1";

// ── Storage ───────────────────────────────────────────────────────────────────

export function loadWAMessages(): WAMessage[] {
  try { return JSON.parse(localStorage.getItem(MSG_KEY) ?? "[]"); }
  catch { return []; }
}

function persistMessage(msg: WAMessage) {
  const msgs = loadWAMessages();
  msgs.unshift(msg);
  localStorage.setItem(MSG_KEY, JSON.stringify(msgs.slice(0, 500)));
}

export function loadWAConfig(): WAConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return DEFAULT_CONFIG;
}

export function saveWAConfig(cfg: Partial<WAConfig>) {
  const current = loadWAConfig();
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...current, ...cfg }));
}

// Dedup registry: track alert keys that have already been fired today
function getSentKeys(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SENT_KEYS) ?? "[]")); }
  catch { return new Set(); }
}

function markSent(key: string) {
  const keys = getSentKeys();
  keys.add(key);
  localStorage.setItem(SENT_KEYS, JSON.stringify([...keys]));
}

export function hasAlreadySent(key: string): boolean {
  return getSentKeys().has(key);
}

// Clear dedup keys (call once at midnight or manually)
export function clearSentKeys() {
  localStorage.removeItem(SENT_KEYS);
}

function generateId() {
  return `wa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ── Priority helpers ──────────────────────────────────────────────────────────

export const WA_PRIORITY_EMOJI: Record<WAPriority, string> = {
  informativa: "ℹ️", importante: "⚠️", urgente: "🚨", critica: "🔴",
};
export const WA_PRIORITY_LABEL: Record<WAPriority, string> = {
  informativa: "Informativa", importante: "Importante", urgente: "Urgente", critica: "Crítica",
};
export const WA_TYPE_EMOJI: Record<WANotificationType, string> = {
  nueva_venta: "✅", stock_critico: "📦", stock_bajo: "⚠️",
  ventas_bajas: "📉", meta_semanal_baja: "📉", meta_atrasada: "🎯",
  tarea_critica: "✅", evento_importante: "📅", recordatorio_proveedor: "📦",
  automatizacion: "⚡", resumen_diario: "📋", resumen_semanal: "📊", manual: "💬",
};

// ── Message builder ───────────────────────────────────────────────────────────

export function buildMessage(params: {
  type: WANotificationType;
  priority: WAPriority;
  title: string;
  alert: string;
  reason: string;
  recommendation: string;
}): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const timeStr = now.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  const { type, priority, title, alert, reason, recommendation } = params;

  return [
    `${WA_PRIORITY_EMOJI[priority]} *${title}*`,
    ``,
    `📌 *Alerta:* ${alert}`,
    `💡 *Motivo:* ${reason}`,
    `⚡ *Prioridad:* ${WA_PRIORITY_LABEL[priority]}`,
    `✅ *Recomendación:* ${recommendation}`,
    ``,
    `📅 ${dateStr} · ${timeStr}`,
    `— Makako OS ${WA_TYPE_EMOJI[type]}`,
  ].join("\n");
}

// ── API call ──────────────────────────────────────────────────────────────────

async function callWAApi(to: string, text: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
  if (!isWhatsAppConfigured || !PHONE_ID || !TOKEN) {
    return { success: false, error: "Sin credenciales — mensaje en cola offline" };
  }
  try {
    const res = await fetch(`${WA_BASE}/${PHONE_ID}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: text, preview_url: false },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      const errMsg = data?.error?.message ?? `HTTP ${res.status}`;
      console.error("[WA] API error:", errMsg, data);
      return { success: false, error: errMsg };
    }
    const msgId = data?.messages?.[0]?.id;
    console.info("[WA] Sent:", msgId);
    return { success: true, messageId: msgId };
  } catch (err) {
    console.error("[WA] Network error:", err);
    return { success: false, error: String(err) };
  }
}

// ── Core send ─────────────────────────────────────────────────────────────────

export async function sendWANotification(params: {
  type: WANotificationType;
  priority: WAPriority;
  title: string;
  alert: string;
  reason: string;
  recommendation: string;
  sourceId?: string;
  sourceType?: string;
  to?: string;
  dedupKey?: string;       // if set, skip if already sent today
}): Promise<WAMessage> {
  const cfg = loadWAConfig();

  // Dedup: skip if same alert already sent today
  if (params.dedupKey && hasAlreadySent(params.dedupKey)) {
    const msg: WAMessage = {
      id: generateId(), type: params.type, priority: params.priority,
      title: params.title, body: "", sentAt: new Date().toISOString(),
      status: "pending", error: "Deduplicado — ya enviado hoy",
      sourceId: params.sourceId, sourceType: params.sourceType,
      recipient: cfg.defaultRecipient,
    };
    return msg;
  }

  const recipient = params.to ?? cfg.defaultRecipient ?? DEFAULT_TO ?? "";
  const body = buildMessage(params);
  const msg: WAMessage = {
    id: generateId(), type: params.type, priority: params.priority,
    title: params.title, body, sentAt: new Date().toISOString(),
    status: "pending", sourceId: params.sourceId, sourceType: params.sourceType,
    recipient,
  };

  if (!isWhatsAppConfigured) {
    msg.status = "offline";
    msg.error = "Sin credenciales — mensaje guardado en cola";
    persistMessage(msg);
    return msg;
  }

  const result = await callWAApi(recipient, body);
  msg.status = result.success ? "sent" : "failed";
  msg.error = result.error;
  persistMessage(msg);

  if (result.success && params.dedupKey) markSent(params.dedupKey);
  return msg;
}

// ─────────────────────────────────────────────────────────────────────────────
// PRE-BUILT NOTIFICATION SENDERS
// Each matches one of the 5 required automations + helpers
// ─────────────────────────────────────────────────────────────────────────────

// 1. Nueva venta registrada ──────────────────────────────────────────────────
export async function notifyNuevaVenta(params: {
  productName: string;
  quantity: number;
  total: number;
  profit: number;
  paymentMethod: string;
}) {
  const cfg = loadWAConfig();
  if (!cfg.notify.nuevaVenta) return null;
  const { productName, quantity, total, profit, paymentMethod } = params;
  return sendWANotification({
    type: "nueva_venta",
    priority: "informativa",
    title: "✅ Venta registrada",
    alert: `${quantity} u. de ${productName} — $${total.toLocaleString("es-AR")} (${paymentMethod})`,
    reason: "Venta completada y registrada en el sistema",
    recommendation: `Utilidad de $${profit.toLocaleString("es-AR")}. Stock actualizado automáticamente`,
    sourceType: "venta",
  });
}

// 2. Stock bajo (advertencia antes del crítico) ──────────────────────────────
export async function notifyStockBajo(productName: string, stock: number, minStock: number, dedupKey: string) {
  const cfg = loadWAConfig();
  if (!cfg.notify.stockBajo) return null;
  return sendWANotification({
    type: "stock_bajo",
    priority: "importante",
    title: `⚠️ Stock bajo: ${productName}`,
    alert: `${productName} está por agotarse — quedan ${stock} unidades (mínimo: ${minStock})`,
    reason: "El nivel de stock está cerca del umbral mínimo operativo",
    recommendation: "Iniciar proceso de reposición con el proveedor antes de que se agote",
    sourceType: "stock_bajo",
    dedupKey,
  });
}

// 3. Stock crítico / agotado ──────────────────────────────────────────────────
export async function notifyStockCritico(productName: string, stock: number, minStock: number) {
  const cfg = loadWAConfig();
  if (!cfg.notify.stockCritico) return null;
  return sendWANotification({
    type: "stock_critico",
    priority: stock === 0 ? "critica" : "urgente",
    title: `📦 Stock crítico: ${productName}`,
    alert: `${productName} tiene ${stock === 0 ? "stock AGOTADO" : `solo ${stock} unidades`} (mínimo: ${minStock})`,
    reason: "El stock está en nivel crítico — riesgo de perder ventas",
    recommendation: stock === 0
      ? "Contactar proveedor de inmediato. Pausar publicaciones hasta reponer"
      : `Ordenar reposición urgente. Quedan ~${stock} unidades`,
    sourceType: "stock_critico",
    dedupKey: `stock_critico:${productName}`,
  });
}

// 4. Meta semanal baja ────────────────────────────────────────────────────────
export async function notifyMetaSemanalBaja(actual: number, objetivo: number, dropPercent: number) {
  const cfg = loadWAConfig();
  if (!cfg.notify.metasSemanalBaja) return null;
  return sendWANotification({
    type: "meta_semanal_baja",
    priority: dropPercent > 50 ? "critica" : "urgente",
    title: "📉 Vas bajo la meta semanal de ventas",
    alert: `Ventas esta semana: $${actual.toLocaleString("es-AR")} vs objetivo $${objetivo.toLocaleString("es-AR")} (${dropPercent}% abajo)`,
    reason: "El ritmo de ventas semanal no alcanza para cumplir la meta mensual",
    recommendation: "Activar estrategia de contenido, stories, promoción o contacto directo con clientes",
    sourceType: "meta_semanal_baja",
    dedupKey: `meta_semanal_baja:${new Date().toISOString().slice(0, 10)}`,
  });
}

// 5. Meta atrasada ────────────────────────────────────────────────────────────
export async function notifyMetaAtrasada(metaTitle: string, progress: number, deadline: string, goalId: string) {
  const cfg = loadWAConfig();
  if (!cfg.notify.metasAtrasadas) return null;
  return sendWANotification({
    type: "meta_atrasada",
    priority: progress < 30 ? "critica" : "importante",
    title: `🎯 Meta atrasada: ${metaTitle}`,
    alert: `"${metaTitle}" está al ${progress}% con vencimiento el ${deadline}`,
    reason: "El ritmo de avance no alcanza para cumplir la meta en el plazo",
    recommendation: "Revisar plan de acción y establecer acciones concretas para esta semana",
    sourceType: "meta_atrasada",
    dedupKey: `meta_atrasada:${goalId}:${new Date().toISOString().slice(0, 10)}`,
  });
}

// 6. Tarea crítica pendiente ──────────────────────────────────────────────────
export async function notifyTareaCritica(taskTitle: string, dueDate: string, taskId: string) {
  const cfg = loadWAConfig();
  if (!cfg.notify.tareasCriticas) return null;
  return sendWANotification({
    type: "tarea_critica",
    priority: "urgente",
    title: "✅ Tarea crítica pendiente",
    alert: `"${taskTitle}" está marcada como crítica y vence ${dueDate}`,
    reason: "Existe una tarea de máxima prioridad sin completar",
    recommendation: "Atender esta tarea antes de finalizar el día",
    sourceType: "tarea_critica",
    dedupKey: `tarea_critica:${taskId}:${new Date().toISOString().slice(0, 10)}`,
  });
}

// 7. Evento importante ────────────────────────────────────────────────────────
export async function notifyEventoImportante(params: {
  eventTitle: string;
  time: string;
  date?: string;
  notes?: string;
}) {
  const cfg = loadWAConfig();
  if (!cfg.notify.eventosImportantes) return null;
  const { eventTitle, time, notes } = params;
  return sendWANotification({
    type: "evento_importante",
    priority: "importante",
    title: `📅 Evento: ${eventTitle}`,
    alert: `Hoy tenés "${eventTitle}" a las ${time}`,
    reason: notes ?? "Evento programado para hoy en tu agenda",
    recommendation: "Preparar todo con anticipación para llegar puntual",
    sourceType: "evento",
    dedupKey: `evento:${eventTitle}:${new Date().toISOString().slice(0, 10)}`,
  });
}

// 8. Recordatorio de proveedor ────────────────────────────────────────────────
export async function notifyRecordatorioProveedor(params: {
  supplier?: string;
  products?: string[];
  notes?: string;
}) {
  const cfg = loadWAConfig();
  if (!cfg.notify.recordatorioProveedor) return null;
  const { supplier, products, notes } = params;
  const productList = products?.join(", ") ?? "stock general";
  return sendWANotification({
    type: "recordatorio_proveedor",
    priority: "importante",
    title: "📦 Recordatorio: pedido a proveedor",
    alert: `Debes hacer el pedido de reposición${supplier ? ` a ${supplier}` : ""} — ${productList}`,
    reason: notes ?? "Stock próximo a agotarse — es momento de hacer el pedido",
    recommendation: "Contactar al proveedor hoy para asegurar disponibilidad y tiempo de entrega",
    sourceType: "recordatorio_proveedor",
  });
}

// 9. Resumen diario ────────────────────────────────────────────────────────────
export async function sendResumenDiario(params: {
  totalVentas: number; utilidad: number; ventasCount: number;
  alertasActivas: number; tareasPendientes: number;
}) {
  const { totalVentas, utilidad, ventasCount, alertasActivas, tareasPendientes } = params;
  const today = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  const cfg = loadWAConfig();
  const body = [
    `📋 *Resumen diario — ${today}*`,
    ``,
    `💰 Ventas: $${totalVentas.toLocaleString("es-AR")} (${ventasCount} transacciones)`,
    `📈 Utilidad: $${utilidad.toLocaleString("es-AR")}`,
    `⚡ Alertas activas: ${alertasActivas}`,
    `✅ Tareas pendientes: ${tareasPendientes}`,
    ``,
    `— Makako OS 🚀`,
  ].join("\n");

  const msg: WAMessage = {
    id: generateId(), type: "resumen_diario", priority: "informativa",
    title: "Resumen diario", body, sentAt: new Date().toISOString(),
    status: "pending", recipient: cfg.defaultRecipient,
  };

  if (!isWhatsAppConfigured) {
    msg.status = "offline";
    msg.error = "Sin credenciales";
    persistMessage(msg);
    return msg;
  }

  const result = await callWAApi(cfg.defaultRecipient, body);
  msg.status = result.success ? "sent" : "failed";
  msg.error = result.error;
  persistMessage(msg);
  return msg;
}

// ── Stats ─────────────────────────────────────────────────────────────────────

export function getWAStats(messages: WAMessage[]) {
  return {
    total: messages.length,
    sent: messages.filter((m) => m.status === "sent").length,
    failed: messages.filter((m) => m.status === "failed").length,
    pending: messages.filter((m) => m.status === "pending").length,
    offline: messages.filter((m) => m.status === "offline").length,
    critical: messages.filter((m) => m.priority === "critica").length,
    last24h: messages.filter((m) => Date.now() - new Date(m.sentAt).getTime() < 86_400_000).length,
    today: messages.filter((m) => m.sentAt.startsWith(new Date().toISOString().slice(0, 10))).length,
  };
}
