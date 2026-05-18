// ─── Make.com Webhook Client ──────────────────────────────────
// Sends structured action payloads to Make.com scenarios.
// Primary URL: env var VITE_MAKE_WEBHOOK_URL or seeded default.

import type { ScheduledEvent } from "./calendarScheduler";

export type MakeTool =
  | "create_calendar_event"
  | "create_task_event"
  | "restock_alert"
  | "sale_notification"

export interface MakeConfig {
  webhooks: Partial<Record<MakeTool, string>>;
  primaryUrl: string;
  enabled: boolean;
}

export interface MakeResult {
  success: boolean;
  tool: MakeTool;
  response?: unknown;
  error?: string;
  duration_ms: number;
  status_code?: number;
}

const CONFIG_KEY = "makako-make-config-v1";
const LOG_KEY    = "makako-make-log-v1";

// ─── Primary webhook URL ──────────────────────────────────────
// Falls back to env var, then to the seeded default.
const ENV_URL = (import.meta.env.VITE_MAKE_WEBHOOK_URL as string) ?? "";
const SEEDED_URL = "https://hook.eu1.make.com/lgc3g8cbvv5y42ju01c5myi5nhyaqard";

// ─── Config persistence ───────────────────────────────────────

export function loadMakeConfig(): MakeConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    const saved: MakeConfig = raw ? JSON.parse(raw) : { webhooks: {}, primaryUrl: "", enabled: false };
    // Always apply seeded URL if nothing is set
    if (!saved.primaryUrl) {
      saved.primaryUrl = ENV_URL || SEEDED_URL;
      saved.enabled = true;
    }
    return saved;
  } catch {
    return { webhooks: {}, primaryUrl: ENV_URL || SEEDED_URL, enabled: true };
  }
}

export function saveMakeConfig(cfg: MakeConfig) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

// ─── Initialize (call once at app boot) ──────────────────────
// Persists the seeded URL to localStorage so the UI reflects it.

export function initMakeWebhook() {
  try {
    const raw    = localStorage.getItem(CONFIG_KEY);
    const stored = raw ? JSON.parse(raw) : null;
    // Only write if primaryUrl is absent in the stored value
    if (!stored?.primaryUrl) {
      const next: MakeConfig = {
        webhooks: stored?.webhooks ?? {},
        primaryUrl: ENV_URL || SEEDED_URL,
        enabled: true,
      };
      localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
    }
  } catch {
    localStorage.setItem(CONFIG_KEY, JSON.stringify({
      webhooks: {},
      primaryUrl: ENV_URL || SEEDED_URL,
      enabled: true,
    }));
  }
}

// ─── URL resolution ───────────────────────────────────────────
// Per-tool URL → primary URL → seeded default

export function getMakeWebhook(tool: MakeTool): string | undefined {
  const cfg = loadMakeConfig();
  return cfg.webhooks[tool] || cfg.primaryUrl || ENV_URL || SEEDED_URL || undefined;
}

export function setMakeWebhook(tool: MakeTool, url: string) {
  const cfg = loadMakeConfig();
  cfg.webhooks[tool] = url.trim();
  cfg.enabled = true;
  saveMakeConfig(cfg);
}

export function setPrimaryUrl(url: string) {
  const cfg = loadMakeConfig();
  cfg.primaryUrl = url.trim();
  cfg.enabled = true;
  saveMakeConfig(cfg);
}

export function isMakeConfigured(): boolean {
  const cfg = loadMakeConfig();
  return !!(cfg.enabled && (cfg.primaryUrl || Object.values(cfg.webhooks).some((u) => !!u)));
}

// ─── Log persistence ──────────────────────────────────────────

export interface MakeLog {
  id: string;
  tool: MakeTool | "test";
  success: boolean;
  timestamp: string;
  duration_ms: number;
  summary: string;
  url: string;
  payload?: unknown;
  response_text?: string;
  status_code?: number;
  error?: string;
}

export function loadMakeLogs(): MakeLog[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
  } catch { return []; }
}

export function clearMakeLogs() {
  localStorage.removeItem(LOG_KEY);
}

function addLog(log: MakeLog) {
  const logs = loadMakeLogs();
  logs.unshift(log);
  localStorage.setItem(LOG_KEY, JSON.stringify(logs.slice(0, 100)));
}

// ─── Core webhook sender ──────────────────────────────────────

export async function triggerMakeWebhook(
  tool: MakeTool,
  data: Record<string, unknown>,
): Promise<MakeResult> {
  const start = Date.now();
  const url   = getMakeWebhook(tool);

  if (!url) {
    return { success: false, tool, error: "Sin URL configurada para este webhook.", duration_ms: 0 };
  }

  // Build payload: top-level simple fields + nested data for Make mapping
  const payload = {
    // Simple top-level fields (easy to map in Make)
    source:     "Makako OS",
    tool,
    task:       String(data.title ?? data.product_name ?? data.summary ?? ""),
    priority:   String(data.priority ?? "normal"),
    product:    String(data.product_name ?? data.title ?? ""),
    quantity:   data.quantity ?? null,
    date:       data.date ?? new Date().toISOString().split("T")[0],
    timestamp:  new Date().toISOString(),
    // Full structured data for advanced mapping
    data,
  };

  let response_text = "";
  let status_code   = 0;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const duration_ms = Date.now() - start;
    status_code       = res.status;
    response_text     = await res.text().catch(() => "");

    const success = res.ok;

    console.log(`[Make.com] ${tool} → ${res.status} (${duration_ms}ms)`, success ? "✅" : "❌", response_text);

    addLog({
      id: `mk_${Date.now()}`,
      tool,
      success,
      timestamp: new Date().toISOString(),
      duration_ms,
      summary: buildLogSummary(tool, data),
      url: url.replace(/\/[^/]+$/, "/***"),   // mask last segment for privacy
      payload,
      response_text: response_text.slice(0, 300),
      status_code,
      error: success ? undefined : `HTTP ${status_code}: ${response_text.slice(0, 200)}`,
    });

    return { success, tool, response: response_text, duration_ms, status_code };
  } catch (err) {
    const duration_ms = Date.now() - start;
    const error       = err instanceof Error ? err.message : String(err);
    console.error(`[Make.com] ${tool} → ERROR:`, error);
    addLog({
      id: `mk_${Date.now()}`,
      tool,
      success: false,
      timestamp: new Date().toISOString(),
      duration_ms,
      summary: buildLogSummary(tool, data),
      url: url.replace(/\/[^/]+$/, "/***"),
      payload,
      error,
    });
    return { success: false, tool, error, duration_ms };
  }
}

// ─── Test webhook ─────────────────────────────────────────────

export async function sendTestWebhook(url?: string): Promise<MakeResult> {
  const targetUrl = url || getMakeWebhook("create_task_event") || SEEDED_URL;
  const start     = Date.now();

  const payload = {
    source:    "Makako OS",
    tool:      "test" as const,
    task:      "Test de conexión — Makako OS",
    priority:  "normal",
    product:   "",
    date:      new Date().toISOString().split("T")[0],
    timestamp: new Date().toISOString(),
    data: {
      title:            "Test de conexión — Makako OS",
      description:      "Prueba automática enviada desde la configuración de Makako OS",
      date:             new Date().toISOString().split("T")[0],
      start_datetime:   new Date().toISOString(),
      end_datetime:     new Date(Date.now() + 30 * 60_000).toISOString(),
      duration_minutes: 30,
      priority:         "normal",
      category:         "operaciones",
      timezone:         Intl.DateTimeFormat().resolvedOptions().timeZone,
      app:              "Makako OS",
    },
  };

  let response_text = "";
  let status_code   = 0;

  try {
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const duration_ms = Date.now() - start;
    status_code       = res.status;
    response_text     = await res.text().catch(() => "");
    const success     = res.ok;

    console.log(`[Make.com] TEST → ${res.status} (${duration_ms}ms)`, success ? "✅" : "❌");

    addLog({
      id:           `mk_test_${Date.now()}`,
      tool:         "create_task_event",
      success,
      timestamp:    new Date().toISOString(),
      duration_ms,
      summary:      "🧪 Test de conexión",
      url:          targetUrl.replace(/\/[^/]+$/, "/***"),
      payload,
      response_text: response_text.slice(0, 300),
      status_code,
      error: success ? undefined : `HTTP ${status_code}: ${response_text.slice(0, 200)}`,
    });

    return { success, tool: "create_task_event", response: response_text, duration_ms, status_code };
  } catch (err) {
    const duration_ms = Date.now() - start;
    const error       = err instanceof Error ? err.message : String(err);
    addLog({
      id:           `mk_test_${Date.now()}`,
      tool:         "create_task_event",
      success:      false,
      timestamp:    new Date().toISOString(),
      duration_ms,
      summary:      "🧪 Test de conexión",
      url:          targetUrl.replace(/\/[^/]+$/, "/***"),
      payload,
      error,
    });
    return { success: false, tool: "create_task_event", error, duration_ms };
  }
}

function buildLogSummary(tool: MakeTool | "test", data: Record<string, unknown>): string {
  switch (tool) {
    case "create_calendar_event":
    case "create_task_event":
      return `Evento: "${data.title ?? data.summary ?? "Sin título"}" — ${data.date ?? ""}`;
    case "restock_alert":
      return `Restock: ${data.product_name ?? "?"} (${data.quantity ?? "?"} u.)`;
    case "sale_notification":
      return `Venta: ${data.product_name ?? "?"} × ${data.quantity ?? "?"} = $${data.total ?? "?"}`;
    default:
      return "Test de conexión";
  }
}

// ─── Payload builders ─────────────────────────────────────────

export function buildCalendarEventPayload(params: {
  title: string;
  description?: string;
  date: string;
  time?: string;
  duration_minutes?: number;
  priority?: string;
  category?: string;
  colorId?: string;
  source_id?: string;
}): Record<string, unknown> {
  const time     = params.time ?? "09:00";
  const duration = params.duration_minutes ?? 30;
  const startDt  = new Date(`${params.date}T${time}:00`);
  const endDt    = new Date(startDt.getTime() + duration * 60_000);
  const toISO    = (d: Date) => d.toISOString();

  return {
    // Top-level simple fields (easy to map in Make.com)
    title:            params.title,
    summary:          params.title,
    date:             params.date,
    time,
    start_time:       time,
    duration:         duration,
    priority:         params.priority ?? "normal",
    category:         params.category ?? "operaciones",
    // Full structured data for advanced Make.com mapping
    description:      params.description ?? "",
    start_datetime:   toISO(startDt),
    end_datetime:     toISO(endDt),
    duration_minutes: duration,
    colorId:          params.colorId ?? "8",
    source_id:        params.source_id ?? "",
    timezone:         Intl.DateTimeFormat().resolvedOptions().timeZone,
    app:              "Makako OS",
  };
}

// Build a fully-scheduled payload from the calendarScheduler result
export function buildScheduledEventPayload(
  event: ScheduledEvent
): Record<string, unknown> {
  return {
    // Simple top-level mapping for Make.com modules
    title:          event.title,
    summary:        event.title,
    task:           event.rawTitle,
    date:           event.date,
    time:           event.time,
    start_time:     event.time,
    duration:       event.duration,
    priority:       event.priority,
    category:       event.category,
    // Structured data
    description:    event.description,
    start_datetime: event.start_datetime,
    end_datetime:   event.end_datetime,
    duration_minutes: event.duration,
    colorId:        event.colorId,
    block_label:    event.block_label,
    priority_label: event.priority_label,
    category_label: event.category_label,
    emoji:          event.emoji,
    timezone:       event.timezone,
    app:            "Makako OS",
  };
}

export function buildRestockAlertPayload(params: {
  product_name: string;
  product_id: string;
  current_stock: number;
  min_stock: number;
  quantity?: number;
}): Record<string, unknown> {
  return {
    ...params,
    urgency:   params.current_stock === 0 ? "critica" : "urgente",
    title:     `Reponer ${params.product_name}`,
    date:      new Date().toISOString().split("T")[0],
    timestamp: new Date().toISOString(),
    app:       "Makako OS",
  };
}

export function buildSaleNotificationPayload(params: {
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  payment_method: string;
}): Record<string, unknown> {
  return {
    ...params,
    title:     `Venta: ${params.product_name} × ${params.quantity}`,
    date:      new Date().toISOString().split("T")[0],
    timestamp: new Date().toISOString(),
    app:       "Makako OS",
  };
}
