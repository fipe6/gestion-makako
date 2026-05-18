import type { Task } from "./types";
import { TASK_CATEGORY_LABELS, TASK_PRIORITY_LABELS } from "./types";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;
const SCOPES = "https://www.googleapis.com/auth/calendar.events";
const DISCOVERY_DOC = "https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest";

export const GAPI_CALL_TIMEOUT = 15_000;
export const BULK_SYNC_TIMEOUT = 90_000;

export type CalendarSyncStatus = "synced" | "pending" | "failed" | "not_connected";

export interface CalendarSession {
  connected: boolean;
  userEmail: string;
  userName: string;
  userPicture: string;
  accessToken: string;
  expiresAt: number;
}

export interface SyncLog {
  taskId: string;
  taskTitle: string;
  eventId: string;
  action: "created" | "updated" | "deleted" | "test";
  timestamp: string;
  success: boolean;
  error?: string;
  debug?: string;
}

const SESSION_KEY = "makako-gcal-session-v1";
const LOG_KEY = "makako-gcal-log-v1";

// ─── Session persistence ──────────────────────────────────────

export function loadCalendarSession(): CalendarSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s: CalendarSession = JSON.parse(raw);
    if (s.expiresAt && Date.now() > s.expiresAt) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch { return null; }
}

export function saveCalendarSession(s: CalendarSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

export function clearCalendarSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function isTokenValid(session: CalendarSession | null): boolean {
  if (!session) return false;
  return session.expiresAt - Date.now() > 2 * 60 * 1000;
}

export function loadSyncLogs(): SyncLog[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
  } catch { return []; }
}

function addSyncLog(log: SyncLog) {
  const logs = loadSyncLogs();
  logs.unshift(log);
  localStorage.setItem(LOG_KEY, JSON.stringify(logs.slice(0, 200)));
}

// ─── Timeout wrapper ─────────────────────────────────────────
// GAPI Promises can hang forever on auth errors — this forces rejection.

function withTimeout<T>(promise: Promise<T>, ms = GAPI_CALL_TIMEOUT, label = "GAPI call"): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timeout (${ms / 1000}s): ${label} no respondió. Verificá tu conexión.`)),
      ms
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// ─── Guard: verify GAPI + Calendar API are ready ─────────────
// gapi.client.* resolves even for HTTP errors — we must check status.
// Also, if discovery doc failed, window.gapi.client.calendar is undefined.

function assertCalendarReady() {
  if (!window.gapi?.client) {
    throw new Error("Google API client no está cargado. Recargá la página e intentá de nuevo.");
  }
  if (!window.gapi.client.calendar?.events) {
    throw new Error("Google Calendar API no está inicializada. Reconectá tu cuenta.");
  }
}

// Parse GAPI response — throws if HTTP error, returns result if OK.
function checkGapiResponse<T extends { id?: string }>(
  response: gapi.client.Response<T>,
  label: string
): T {
  if (response.status < 200 || response.status >= 300) {
    // Build a clear error message from GAPI error body
    let detail = "";
    try {
      const body = typeof response.body === "string" ? JSON.parse(response.body) : response.body;
      const err = body?.error;
      if (err) {
        const code = err.code ?? response.status;
        const msg = err.message ?? "";
        if (code === 401) detail = "Token expirado o inválido. Reconectá el calendario.";
        else if (code === 403) detail = "Sin permisos para Google Calendar. Verificá los scopes en Google Cloud Console.";
        else if (code === 400) detail = `Datos inválidos: ${msg}`;
        else if (code === 404) detail = "Evento no encontrado (puede haberse eliminado en Calendar).";
        else detail = `${code}: ${msg}`;
      }
    } catch { detail = `HTTP ${response.status}`; }
    throw new Error(`Error en ${label} — ${detail || `HTTP ${response.status}`}`);
  }
  return response.result;
}

// ─── OAuth diagnostics ───────────────────────────────────────

export function getOAuthDiagnostics() {
  const origin = window.location.origin;
  const clientIdSet = Boolean(CLIENT_ID);
  const clientIdValid = clientIdSet && CLIENT_ID.endsWith(".apps.googleusercontent.com");
  const calendarApiReady = Boolean(window.gapi?.client?.calendar?.events);
  const tokenSet = Boolean(window.gapi?.client?.getToken?.()?.access_token);
  return { origin, clientIdSet, clientIdValid, calendarApiReady, tokenSet };
}

export function formatGoogleError(err: unknown): string {
  if (!err) return "Error desconocido";
  try {
    if (typeof err === "string") return err;
    if (err instanceof Error) return err.message;

    // Google GIS sometimes uses non-enumerable properties — access directly.
    const get = (key: string): unknown =>
      (err as Record<string, unknown>)[key] ??
      Object.getOwnPropertyDescriptor(err as object, key)?.value;

    const errType = get("type");
    const errCode = get("error");
    const errDesc = get("error_description") ?? get("message");

    // Log raw for debugging (DevTools → Console shows the real object)
    console.warn("[Calendar] raw Google error:", JSON.stringify(err), err);

    if (errType === "popup_closed" || errType === "popup_closed_by_user") {
      return "Ventana cerrada antes de autorizar. Intentá de nuevo.";
    }
    if (errType === "popup_failed_to_open") {
      return "El popup fue bloqueado. Permitir popups para este sitio en el navegador.";
    }
    if (errType === "unknown") {
      return `Origin no autorizado: ${window.location.origin}. Agregá este origen en Google Cloud Console → Credenciales → Orígenes JavaScript autorizados.`;
    }
    if (errType && typeof errType === "string") {
      return `Error de Google (tipo: ${errType}). ${errDesc ? String(errDesc) : "Revisá la configuración OAuth."}`;
    }
    if (errCode) {
      const code = String(errCode);
      if (code === "access_denied") return "Acceso denegado. Verificá que tu cuenta esté en la lista de testers en Google Cloud Console (OAuth consent screen → Test users).";
      if (code === "origin_mismatch" || code === "redirect_uri_mismatch") {
        return `Origin no autorizado: ${window.location.origin}. Agregalo en Google Cloud Console → Credenciales.`;
      }
      return `Google error: ${code}${errDesc ? ` — ${errDesc}` : ""}`;
    }

    // Last resort: try JSON, then all enumerable+own keys, then toString
    const json = JSON.stringify(err);
    if (json && json !== "{}" && json !== "null") return `Error de Google: ${json}`;
    const keys = [...Object.getOwnPropertyNames(err as object)];
    if (keys.length) {
      const pairs = keys.map(k => `${k}: ${String((err as Record<string, unknown>)[k])}`).join(", ");
      return `Error de Google: ${pairs}`;
    }
    return "Error de autenticación. Intentá reconectar Google Calendar o revisá la consola del navegador para más detalles.";
  } catch {
    return String(err);
  }
}

// ─── GAPI / GIS loader ───────────────────────────────────────

let gapiReady = false;
let tokenClient: google.accounts.oauth2.TokenClient | null = null;

declare global {
  interface Window {
    gapi: typeof gapi;
    google: typeof google;
    onGapiLoaded: () => void;
    onGisLoaded: () => void;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement("script");
    s.src = src; s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`No se pudo cargar: ${src}`));
    document.head.appendChild(s);
  });
}

export async function initGoogleCalendar(): Promise<void> {
  if (gapiReady) return;
  await Promise.all([
    loadScript("https://apis.google.com/js/api.js"),
    loadScript("https://accounts.google.com/gsi/client"),
  ]);
  await new Promise<void>((resolve) => window.gapi.load("client", resolve));
  await withTimeout(
    window.gapi.client.init({ discoveryDocs: [DISCOVERY_DOC] }),
    20_000,
    "gapi.client.init"
  );
  gapiReady = true;
}

export function createTokenClient(
  onSuccess: (token: google.accounts.oauth2.TokenResponse) => void,
  onError: (err: google.accounts.oauth2.ClientConfigError) => void,
): google.accounts.oauth2.TokenClient {
  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: (resp) => {
      const r = resp as unknown as { error?: string };
      if (r.error) {
        console.error("[Calendar] token callback error:", JSON.stringify(resp), resp);
        onError(resp as unknown as google.accounts.oauth2.ClientConfigError);
      } else {
        console.log("[Calendar] token callback success, expires_in:", (resp as unknown as { expires_in?: number }).expires_in);
        onSuccess(resp);
      }
    },
    error_callback: (err: unknown) => {
      // Log the raw object — even if JSON.stringify returns {} the browser console
      // will show the real prototype and non-enumerable props.
      console.error("[Calendar] error_callback raw:", JSON.stringify(err), err);
      console.error("[Calendar] error_callback keys:", Object.getOwnPropertyNames(err as object));
      onError(err as google.accounts.oauth2.ClientConfigError);
    },
  } as google.accounts.oauth2.TokenClientConfig);
  return tokenClient;
}

export function setAccessToken(token: string) {
  window.gapi.client.setToken({ access_token: token });
}

// ─── Event builder ───────────────────────────────────────────

export function taskToCalendarEvent(task: Task): gapi.client.calendar.EventInput {
  const priorityEmoji: Record<string, string> = {
    critica: "🔴", urgente: "🟠", importante: "🔵", normal: "⚪",
  };
  const emoji = priorityEmoji[task.priority] ?? "⚪";
  const categoryLabel = TASK_CATEGORY_LABELS[task.category] ?? task.category;
  const priorityLabel = TASK_PRIORITY_LABELS[task.priority] ?? task.priority;

  const dateStr = task.date || new Date().toISOString().split("T")[0];
  const timeStr = task.time || "09:00";
  const durationMs = (task.estimatedMinutes || 30) * 60 * 1000;

  const startDt = new Date(`${dateStr}T${timeStr}:00`);
  // Guard: if date parsing failed, use now
  const validStart = isNaN(startDt.getTime()) ? new Date() : startDt;
  const endDt = new Date(validStart.getTime() + durationMs);

  function toRFC3339(d: Date) {
    return d.toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  const description = [
    `📋 Tarea: ${task.title}`,
    `🏷️ Categoría: ${categoryLabel}`,
    `⚡ Prioridad: ${priorityLabel}`,
    task.description ? `📝 Descripción: ${task.description}` : "",
    task.notes ? `💬 Notas: ${task.notes}` : "",
    task.sourceAlertType ? `🤖 Origen: Alerta automática (${task.sourceAlertType})` : "",
    "",
    "— Makako OS",
  ].filter(Boolean).join("\n");

  const colorId: Record<string, string> = {
    critica: "11", urgente: "6", importante: "7", normal: "8",
  };

  return {
    summary: `${emoji} ${task.title}`,
    description,
    start: { dateTime: toRFC3339(validStart), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    end: { dateTime: toRFC3339(endDt), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    colorId: colorId[task.priority] ?? "8",
    extendedProperties: {
      private: {
        makako_task_id: task.id,
        makako_priority: task.priority,
        makako_category: task.category,
        makako_version: "1",
      },
    },
  };
}

// ─── CRUD operations ─────────────────────────────────────────

export async function createCalendarEvent(task: Task): Promise<{ eventId: string }> {
  assertCalendarReady();
  const event = taskToCalendarEvent(task);
  console.log("[Calendar] createCalendarEvent →", task.title, event.start, event.end);

  const rawResp = await withTimeout(
    window.gapi.client.calendar.events.insert({ calendarId: "primary", resource: event }),
    GAPI_CALL_TIMEOUT,
    `crear: ${task.title}`
  );

  // CRITICAL: check HTTP status — GAPI resolves even on 4xx errors
  const result = checkGapiResponse(rawResp, `crear evento "${task.title}"`);
  const eventId = result.id ?? "";
  console.log("[Calendar] createCalendarEvent ✓ eventId:", eventId, "status:", rawResp.status);

  addSyncLog({
    taskId: task.id, taskTitle: task.title, eventId,
    action: "created", timestamp: new Date().toISOString(), success: true,
    debug: `status=${rawResp.status}`,
  });
  return { eventId };
}

export async function updateCalendarEvent(task: Task, eventId: string): Promise<void> {
  assertCalendarReady();
  const event = taskToCalendarEvent(task);
  console.log("[Calendar] updateCalendarEvent →", task.title, eventId);

  try {
    const rawResp = await withTimeout(
      window.gapi.client.calendar.events.update({ calendarId: "primary", eventId, resource: event }),
      GAPI_CALL_TIMEOUT,
      `actualizar: ${task.title}`
    );
    checkGapiResponse(rawResp, `actualizar evento "${task.title}"`);
    console.log("[Calendar] updateCalendarEvent ✓ status:", rawResp.status);
    addSyncLog({
      taskId: task.id, taskTitle: task.title, eventId,
      action: "updated", timestamp: new Date().toISOString(), success: true,
      debug: `status=${rawResp.status}`,
    });
  } catch (err) {
    const errMsg = String(err).replace(/^Error: /, "");
    console.error("[Calendar] updateCalendarEvent ✗", errMsg);
    addSyncLog({
      taskId: task.id, taskTitle: task.title, eventId,
      action: "updated", timestamp: new Date().toISOString(), success: false, error: errMsg,
    });
    throw err;
  }
}

export async function deleteCalendarEvent(eventId: string, taskId: string, taskTitle: string): Promise<void> {
  assertCalendarReady();
  console.log("[Calendar] deleteCalendarEvent →", taskTitle, eventId);
  try {
    const rawResp = await withTimeout(
      window.gapi.client.calendar.events.delete({ calendarId: "primary", eventId }),
      GAPI_CALL_TIMEOUT,
      `eliminar: ${taskTitle}`
    );
    // 204 No Content is success for delete
    if (rawResp.status !== 204 && rawResp.status !== 200) {
      checkGapiResponse(rawResp as unknown as gapi.client.Response<{ id?: string }>, `eliminar evento "${taskTitle}"`);
    }
    console.log("[Calendar] deleteCalendarEvent ✓ status:", rawResp.status);
    addSyncLog({ taskId, taskTitle, eventId, action: "deleted", timestamp: new Date().toISOString(), success: true });
  } catch (err) {
    const errMsg = String(err).replace(/^Error: /, "");
    addSyncLog({ taskId, taskTitle, eventId, action: "deleted", timestamp: new Date().toISOString(), success: false, error: errMsg });
    throw err;
  }
}

// ─── Test sync — minimal event, full debug output ─────────────

export interface TestSyncResult {
  success: boolean;
  eventId?: string;
  httpStatus?: number;
  error?: string;
  steps: Array<{ step: string; ok: boolean; detail: string }>;
}

export async function testCalendarSync(): Promise<TestSyncResult> {
  const steps: TestSyncResult["steps"] = [];

  // Step 1: GAPI ready?
  const gapiOk = Boolean(window.gapi?.client);
  steps.push({ step: "GAPI client cargado", ok: gapiOk, detail: gapiOk ? "window.gapi.client disponible" : "window.gapi.client es undefined" });
  if (!gapiOk) return { success: false, error: "GAPI no cargado", steps };

  // Step 2: Calendar API ready?
  const calOk = Boolean(window.gapi.client.calendar?.events);
  steps.push({ step: "Calendar API inicializada", ok: calOk, detail: calOk ? "window.gapi.client.calendar.events disponible" : "Falta: recargá la página" });
  if (!calOk) return { success: false, error: "Calendar API no disponible", steps };

  // Step 3: Token set?
  const tokenObj = window.gapi.client.getToken();
  const tokenOk = Boolean(tokenObj?.access_token);
  steps.push({ step: "Token OAuth activo", ok: tokenOk, detail: tokenOk ? "Token presente en gapi.client" : "Sin token — reconectá el calendario" });
  if (!tokenOk) return { success: false, error: "Sin token OAuth", steps };

  // Step 4: Create minimal test event
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const now = new Date();
  const end = new Date(now.getTime() + 30 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

  const testEvent = {
    summary: "🧪 Test Makako OS",
    description: `Evento de prueba creado desde Makako OS el ${now.toLocaleString("es")}.\nPodés eliminarlo.`,
    start: { dateTime: fmt(now), timeZone: tz },
    end: { dateTime: fmt(end), timeZone: tz },
    colorId: "8",
  };

  console.log("[Calendar] testCalendarSync → sending event:", testEvent);

  try {
    const rawResp = await withTimeout(
      window.gapi.client.calendar.events.insert({ calendarId: "primary", resource: testEvent }),
      GAPI_CALL_TIMEOUT,
      "test event"
    );

    console.log("[Calendar] testCalendarSync raw response:", rawResp.status, rawResp.result);

    steps.push({
      step: "GAPI request enviado",
      ok: true,
      detail: `HTTP ${rawResp.status} — respuesta recibida`,
    });

    if (rawResp.status < 200 || rawResp.status >= 300) {
      let errDetail = `HTTP ${rawResp.status}`;
      try {
        const body = JSON.parse(rawResp.body as string);
        errDetail = `${rawResp.status}: ${body?.error?.message ?? rawResp.body}`;
      } catch { /* ignore */ }
      steps.push({ step: "Evento creado en Calendar", ok: false, detail: errDetail });
      addSyncLog({ taskId: "test", taskTitle: "Test sync", eventId: "", action: "test", timestamp: new Date().toISOString(), success: false, error: errDetail });
      return { success: false, httpStatus: rawResp.status, error: errDetail, steps };
    }

    const eventId = rawResp.result?.id ?? "";
    steps.push({ step: "Evento creado en Calendar", ok: Boolean(eventId), detail: eventId ? `eventId: ${eventId}` : "Sin event ID en la respuesta" });
    addSyncLog({ taskId: "test", taskTitle: "Test sync", eventId, action: "test", timestamp: new Date().toISOString(), success: true, debug: `status=${rawResp.status}` });
    return { success: Boolean(eventId), eventId, httpStatus: rawResp.status, steps };

  } catch (err) {
    const errMsg = String(err).replace(/^Error: /, "");
    console.error("[Calendar] testCalendarSync ✗", errMsg);
    steps.push({ step: "GAPI request enviado", ok: false, detail: errMsg });
    addSyncLog({ taskId: "test", taskTitle: "Test sync", eventId: "", action: "test", timestamp: new Date().toISOString(), success: false, error: errMsg });
    return { success: false, error: errMsg, steps };
  }
}

// ─── Alert → Calendar Event ──────────────────────────────────

export async function createAlertCalendarEvent(alert: {
  id: string; title: string; description: string; suggestedAction: string;
  priority: string;
}): Promise<{ eventId: string }> {
  assertCalendarReady();
  const priorityEmoji: Record<string, string> = { critica: "🔴", urgente: "🟠", importante: "🔵", normal: "⚪" };
  const colorId: Record<string, string> = { critica: "11", urgente: "6", importante: "7", normal: "8" };
  const emoji = priorityEmoji[alert.priority] ?? "⚪";

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dateStr = tomorrow.toISOString().split("T")[0];
  const startDt = new Date(`${dateStr}T09:00:00`);
  const endDt   = new Date(startDt.getTime() + 60 * 60 * 1000);
  function toRFC3339(d: Date) { return d.toISOString().replace(/\.\d{3}Z$/, "Z"); }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const event = {
    summary: `${emoji} ${alert.title}`,
    description: ["🤖 Alerta automática — Makako OS", `📝 ${alert.description}`, `⚡ Acción sugerida: ${alert.suggestedAction}`, "", "— Makako OS"].join("\n"),
    start: { dateTime: toRFC3339(startDt), timeZone: tz },
    end:   { dateTime: toRFC3339(endDt),   timeZone: tz },
    colorId: colorId[alert.priority] ?? "8",
  };

  const rawResp = await withTimeout(
    window.gapi.client.calendar.events.insert({ calendarId: "primary", resource: event }),
    GAPI_CALL_TIMEOUT,
    `alerta: ${alert.title}`
  );
  const result = checkGapiResponse(rawResp, `crear alerta "${alert.title}"`);
  const eventId = result.id ?? "";
  addSyncLog({ taskId: alert.id, taskTitle: alert.title, eventId, action: "created", timestamp: new Date().toISOString(), success: true });
  return { eventId };
}

// ─── Bulk sync ───────────────────────────────────────────────

export interface BulkSyncResult {
  created: number;
  updated: number;
  failed: number;
  errors: string[];
}

export async function bulkSyncTasks(
  tasks: Task[],
  onTaskSynced: (taskId: string, eventId: string, synced: boolean) => Promise<void>,
  onProgress?: (done: number, total: number) => void,
): Promise<BulkSyncResult> {
  assertCalendarReady();
  const result: BulkSyncResult = { created: 0, updated: 0, failed: 0, errors: [] };
  const eligible = tasks.filter((t) => t.status !== "cancelada" && t.status !== "completada");
  console.log(`[Calendar] bulkSyncTasks: ${eligible.length} tareas a sincronizar`);

  for (let i = 0; i < eligible.length; i++) {
    const task = eligible[i];
    onProgress?.(i, eligible.length);
    try {
      if (task.calendarSynced && task.calendarEventId) {
        await updateCalendarEvent(task, task.calendarEventId);
        result.updated++;
        await onTaskSynced(task.id, task.calendarEventId, true);
      } else {
        const { eventId } = await createCalendarEvent(task);
        result.created++;
        await onTaskSynced(task.id, eventId, true);
      }
    } catch (err) {
      result.failed++;
      const errMsg = String(err).replace(/^Error: /, "");
      result.errors.push(`${task.title}: ${errMsg}`);
      console.error(`[Calendar] bulkSync ✗ ${task.title}:`, errMsg);
      try { await onTaskSynced(task.id, task.calendarEventId ?? "", false); } catch { /* ignore */ }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  onProgress?.(eligible.length, eligible.length);
  console.log("[Calendar] bulkSyncTasks done:", result);
  return result;
}
