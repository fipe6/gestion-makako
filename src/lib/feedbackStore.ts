export type FeedbackType = "problema" | "mejora" | "aprendizaje" | "proceso_lento";
export type FeedbackStatus = "pendiente" | "en_revision" | "implementado" | "descartado";
export type FeedbackPriority = "baja" | "media" | "alta" | "critica";

export interface FeedbackItem {
  id: string;
  type: FeedbackType;
  title: string;
  description: string;
  module?: string;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
}

export type RoadmapHorizon = "corto" | "mediano" | "largo";
export type RoadmapCategory = "funcional" | "ux" | "ia" | "automatizacion" | "integracion";
export type RoadmapStatus = "idea" | "planeado" | "en_progreso" | "completado";

export interface RoadmapItem {
  id: string;
  horizon: RoadmapHorizon;
  category: RoadmapCategory;
  title: string;
  description: string;
  status: RoadmapStatus;
  priority: number;
  createdAt: string;
}

const FB_KEY = "makako-feedback-v1";
const ROADMAP_KEY = "makako-roadmap-v1";

// ── Feedback ──────────────────────────────────────────────────

function load<T>(key: string, fallback: T[]): T[] {
  try { return JSON.parse(localStorage.getItem(key) ?? "[]") as T[]; } catch { return fallback; }
}

export function getFeedback(): FeedbackItem[] { return load<FeedbackItem>(FB_KEY, []); }

export function addFeedback(data: Omit<FeedbackItem, "id" | "createdAt" | "updatedAt">): FeedbackItem {
  const item: FeedbackItem = {
    ...data,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const items = getFeedback();
  items.unshift(item);
  localStorage.setItem(FB_KEY, JSON.stringify(items));
  return item;
}

export function updateFeedback(id: string, patch: Partial<FeedbackItem>): void {
  const items = getFeedback().map((f) => f.id === id ? { ...f, ...patch, updatedAt: new Date().toISOString() } : f);
  localStorage.setItem(FB_KEY, JSON.stringify(items));
}

export function deleteFeedback(id: string): void {
  localStorage.setItem(FB_KEY, JSON.stringify(getFeedback().filter((f) => f.id !== id)));
}

// ── Roadmap ───────────────────────────────────────────────────

const DEFAULT_ROADMAP: RoadmapItem[] = [
  { id: "r1", horizon: "corto", category: "funcional", title: "Datos reales en producción", description: "Registrar ventas, stock y tareas reales diariamente para validar el sistema.", status: "en_progreso", priority: 1, createdAt: new Date().toISOString() },
  { id: "r2", horizon: "corto", category: "integracion", title: "WhatsApp activo", description: "Configurar notificaciones automáticas de ventas y alertas de stock.", status: "planeado", priority: 2, createdAt: new Date().toISOString() },
  { id: "r3", horizon: "corto", category: "ux", title: "Flujo de venta < 10 segundos", description: "Optimizar el modal de venta para registrar en el menor tiempo posible.", status: "planeado", priority: 3, createdAt: new Date().toISOString() },
  { id: "r4", horizon: "mediano", category: "integracion", title: "Google Sheets sync", description: "Exportar ventas y stock automáticamente a Google Sheets para reportes contables.", status: "idea", priority: 1, createdAt: new Date().toISOString() },
  { id: "r5", horizon: "mediano", category: "integracion", title: "Mercado Libre", description: "Sincronizar órdenes y stock con ML para centralizar operación.", status: "idea", priority: 2, createdAt: new Date().toISOString() },
  { id: "r6", horizon: "mediano", category: "ia", title: "IA predictiva de demanda", description: "Usar historial de ventas para predecir cuándo reabastecer cada producto.", status: "idea", priority: 3, createdAt: new Date().toISOString() },
  { id: "r7", horizon: "largo", category: "integracion", title: "Shopify + Meta Ads", description: "Conectar tienda online y ads para tracking de ROI completo.", status: "idea", priority: 1, createdAt: new Date().toISOString() },
  { id: "r8", horizon: "largo", category: "funcional", title: "Multi-negocio (SaaS)", description: "Arquitectura multi-tenant para manejar múltiples marcas o clientes.", status: "idea", priority: 2, createdAt: new Date().toISOString() },
  { id: "r9", horizon: "largo", category: "ia", title: "Segundo cerebro avanzado", description: "IA que aprende de decisiones pasadas y propone estrategias personalizadas.", status: "idea", priority: 3, createdAt: new Date().toISOString() },
];

export function getRoadmap(): RoadmapItem[] {
  const stored = load<RoadmapItem>(ROADMAP_KEY, []);
  if (stored.length === 0) {
    localStorage.setItem(ROADMAP_KEY, JSON.stringify(DEFAULT_ROADMAP));
    return DEFAULT_ROADMAP;
  }
  return stored;
}

export function addRoadmapItem(data: Omit<RoadmapItem, "id" | "createdAt">): RoadmapItem {
  const item: RoadmapItem = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  const items = getRoadmap();
  items.push(item);
  localStorage.setItem(ROADMAP_KEY, JSON.stringify(items));
  return item;
}

export function updateRoadmapItem(id: string, patch: Partial<RoadmapItem>): void {
  const items = getRoadmap().map((r) => r.id === id ? { ...r, ...patch } : r);
  localStorage.setItem(ROADMAP_KEY, JSON.stringify(items));
}

export function deleteRoadmapItem(id: string): void {
  localStorage.setItem(ROADMAP_KEY, JSON.stringify(getRoadmap().filter((r) => r.id !== id)));
}

// ── Labels ────────────────────────────────────────────────────

export const FEEDBACK_TYPE_LABELS: Record<FeedbackType, string> = {
  problema: "Problema",
  mejora: "Mejora",
  aprendizaje: "Aprendizaje",
  proceso_lento: "Proceso lento",
};

export const FEEDBACK_TYPE_COLORS: Record<FeedbackType, string> = {
  problema: "text-red-400 bg-red-500/10 border-red-500/20",
  mejora: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  aprendizaje: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  proceso_lento: "text-amber-400 bg-amber-500/10 border-amber-500/20",
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  pendiente: "Pendiente",
  en_revision: "En revisión",
  implementado: "Implementado",
  descartado: "Descartado",
};

export const FEEDBACK_PRIORITY_LABELS: Record<FeedbackPriority, string> = {
  baja: "Baja", media: "Media", alta: "Alta", critica: "Crítica",
};

export const ROADMAP_HORIZON_LABELS: Record<RoadmapHorizon, string> = {
  corto: "Corto plazo", mediano: "Mediano plazo", largo: "Largo plazo",
};

export const ROADMAP_CATEGORY_LABELS: Record<RoadmapCategory, string> = {
  funcional: "Funcional",
  ux: "UX / Flujo",
  ia: "IA",
  automatizacion: "Automatización",
  integracion: "Integración",
};

export const ROADMAP_STATUS_LABELS: Record<RoadmapStatus, string> = {
  idea: "Idea",
  planeado: "Planeado",
  en_progreso: "En progreso",
  completado: "Completado",
};

export const ROADMAP_STATUS_COLORS: Record<RoadmapStatus, string> = {
  idea: "text-slate-400 bg-slate-500/10",
  planeado: "text-blue-400 bg-blue-500/10",
  en_progreso: "text-amber-400 bg-amber-500/10",
  completado: "text-emerald-400 bg-emerald-500/10",
};
