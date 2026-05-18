// ─── Calendar Scheduler — Makako OS ──────────────────────────
// Smart scheduling engine: assigns time blocks, durations, and
// priorities to tasks based on category and operational context.
// Designed to scale toward full Calendar Intelligence.

// ─── Operational categories ───────────────────────────────────

export type OpCategory =
  | "ventas"
  | "marketing"
  | "contenido"
  | "inventario"
  | "proveedores"
  | "universidad"
  | "personal"
  | "mma"
  | "finanzas"
  | "operaciones";

export type TaskPriority = "critica" | "urgente" | "importante" | "normal";

// ─── Time block configuration ─────────────────────────────────
// Each category has a preferred start time, duration, emoji, and
// Google Calendar color ID.

export interface TimeBlock {
  time: string;           // HH:MM preferred start
  criticalTime: string;   // HH:MM when priority = critica
  duration: number;       // minutes default
  emoji: string;
  colorId: string;        // Google Calendar color
  description: string;    // human-readable block name
}

export const OPERATIONAL_BLOCKS: Record<OpCategory, TimeBlock> = {
  ventas: {
    time: "10:00", criticalTime: "09:00",
    duration: 30, emoji: "💰", colorId: "10",
    description: "Bloque de ventas · mañana",
  },
  marketing: {
    time: "11:00", criticalTime: "09:30",
    duration: 45, emoji: "📣", colorId: "5",
    description: "Bloque de marketing",
  },
  contenido: {
    time: "16:00", criticalTime: "14:00",
    duration: 60, emoji: "🎬", colorId: "9",
    description: "Bloque creativo · tarde",
  },
  inventario: {
    time: "09:00", criticalTime: "08:30",
    duration: 20, emoji: "📦", colorId: "7",
    description: "Bloque de inventario · apertura",
  },
  proveedores: {
    time: "10:30", criticalTime: "09:00",
    duration: 30, emoji: "🤝", colorId: "6",
    description: "Bloque de proveedores · horario comercial",
  },
  universidad: {
    time: "08:00", criticalTime: "07:30",
    duration: 90, emoji: "🎓", colorId: "8",
    description: "Bloque académico · mañana",
  },
  personal: {
    time: "07:00", criticalTime: "07:00",
    duration: 30, emoji: "🧘", colorId: "2",
    description: "Tiempo personal",
  },
  mma: {
    time: "07:30", criticalTime: "07:00",
    duration: 60, emoji: "🥊", colorId: "11",
    description: "Entrenamiento MMA",
  },
  finanzas: {
    time: "11:30", criticalTime: "09:00",
    duration: 30, emoji: "💳", colorId: "3",
    description: "Bloque financiero",
  },
  operaciones: {
    time: "09:30", criticalTime: "08:00",
    duration: 30, emoji: "⚙️", colorId: "1",
    description: "Bloque operativo",
  },
};

// ─── Priority config ──────────────────────────────────────────

export const PRIORITY_CONFIG: Record<TaskPriority, {
  label: string; emoji: string; durationMultiplier: number; colorId: string;
}> = {
  critica:    { label: "Crítica",    emoji: "🔴", durationMultiplier: 1.5, colorId: "11" },
  urgente:    { label: "Urgente",    emoji: "🟠", durationMultiplier: 1.0, colorId: "6"  },
  importante: { label: "Importante", emoji: "🔵", durationMultiplier: 1.0, colorId: "7"  },
  normal:     { label: "Normal",     emoji: "⚪", durationMultiplier: 1.0, colorId: "8"  },
};

// ─── Category keyword detector ────────────────────────────────

interface CategoryRule {
  keywords: string[];
  category: OpCategory;
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    keywords: ["venta", "vender", "cobrar", "cobro", "precio", "descuento", "cliente", "pedido de cliente"],
    category: "ventas",
  },
  {
    keywords: ["contenido", "grabar", "filmar", "video", "reel", "foto", "post", "story", "instagram", "tiktok", "youtube"],
    category: "contenido",
  },
  {
    keywords: ["marketing", "campaña", "publicidad", "ads", "facebook", "meta", "promocion", "promo", "lanzamiento"],
    category: "marketing",
  },
  {
    keywords: ["inventario", "stock", "reponer", "reposicion", "producto", "almacen", "recuento", "conteo"],
    category: "inventario",
  },
  {
    keywords: ["proveedor", "comprar", "pedido", "cotizacion", "negociar", "contactar proveedor", "llamar proveedor"],
    category: "proveedores",
  },
  {
    keywords: ["universidad", "clase", "examen", "parcial", "tesis", "facultad", "estudio", "estudiar", "materia"],
    category: "universidad",
  },
  {
    keywords: ["mma", "entrena", "pelear", "sparring", "gym", "boxeo", "judo"],
    category: "mma",
  },
  {
    keywords: ["finanzas", "gastos", "contabilidad", "factura", "balance", "flujo de caja", "mercadopago", "transferencia"],
    category: "finanzas",
  },
  {
    keywords: ["personal", "descanso", "medico", "turno", "cumple", "familia", "amigo"],
    category: "personal",
  },
];

// ─── Duration keyword detector ────────────────────────────────

interface DurationRule {
  keywords: string[];
  duration: number; // minutes
}

const DURATION_RULES: DurationRule[] = [
  { keywords: ["reunion", "meeting", "junta", "llamada larga", "videollamada", "zoom"], duration: 60 },
  { keywords: ["llamar", "contactar", "hablar", "consultar", "coordinar"],               duration: 30 },
  { keywords: ["grabar", "filmar", "editar", "producir"],                                duration: 60 },
  { keywords: ["analizar", "revisar", "planificar", "organizar", "estrategia"],          duration: 45 },
  { keywords: ["examen", "parcial", "final"],                                             duration: 120 },
  { keywords: ["entrena", "sparring", "mma"],                                             duration: 60 },
  { keywords: ["conteo", "inventario", "stock", "recuento"],                              duration: 20 },
  { keywords: ["transferir", "pagar", "cobrar"],                                          duration: 15 },
];

// ─── Normalizer ───────────────────────────────────────────────

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// ─── Detectors ────────────────────────────────────────────────

export function detectCategory(title: string): OpCategory {
  const t = norm(title);
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => t.includes(norm(kw)))) {
      return rule.category;
    }
  }
  return "operaciones";
}

export function detectDuration(title: string, category: OpCategory, priority: TaskPriority): number {
  const t = norm(title);
  let base: number | null = null;

  for (const rule of DURATION_RULES) {
    if (rule.keywords.some((kw) => t.includes(norm(kw)))) {
      base = rule.duration;
      break;
    }
  }

  if (base === null) {
    base = OPERATIONAL_BLOCKS[category].duration;
  }

  return Math.round(base * PRIORITY_CONFIG[priority].durationMultiplier);
}

export function getScheduledTime(category: OpCategory, priority: TaskPriority): string {
  const block = OPERATIONAL_BLOCKS[category];
  return priority === "critica" ? block.criticalTime : block.time;
}

// ─── Main scheduler ───────────────────────────────────────────
// Returns a complete scheduled event descriptor.

export interface ScheduledEvent {
  title:            string;   // clean title with priority emoji
  rawTitle:         string;   // original title
  date:             string;   // YYYY-MM-DD (today by default)
  time:             string;   // HH:MM
  duration:         number;   // minutes
  category:         OpCategory;
  priority:         TaskPriority;
  colorId:          string;
  emoji:            string;
  description:      string;
  start_datetime:   string;   // ISO 8601
  end_datetime:     string;   // ISO 8601
  timezone:         string;
  block_label:      string;   // "Bloque creativo · tarde"
  priority_label:   string;
  category_label:   string;
}

export function scheduleTask(
  rawTitle: string,
  priority: TaskPriority = "normal",
  dateOverride?: string,
  timeOverride?: string,
): ScheduledEvent {
  const category   = detectCategory(rawTitle);
  const duration   = detectDuration(rawTitle, category, priority);
  const time       = timeOverride ?? getScheduledTime(category, priority);
  const date       = dateOverride ?? new Date().toISOString().split("T")[0];
  const tz         = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const block      = OPERATIONAL_BLOCKS[category];
  const pConfig    = PRIORITY_CONFIG[priority];

  // Build ISO datetimes
  const startDt = new Date(`${date}T${time}:00`);
  if (isNaN(startDt.getTime())) {
    // Fallback if datetime is invalid
    startDt.setTime(new Date().getTime());
  }
  const endDt = new Date(startDt.getTime() + duration * 60_000);

  // Google Calendar color: priority overrides category for critica/urgente
  const colorId = (priority === "critica" || priority === "urgente")
    ? pConfig.colorId
    : block.colorId;

  const title = `${pConfig.emoji} ${rawTitle}`;

  const description = [
    `📋 Tarea: ${rawTitle}`,
    `⚡ Prioridad: ${pConfig.label}`,
    `🏷️ Categoría: ${CATEGORY_LABELS[category]}`,
    `🕐 Horario: ${time} (${duration} min)`,
    `📍 Bloque: ${block.description}`,
    "",
    "— Creado desde Makako OS",
  ].join("\n");

  return {
    title,
    rawTitle,
    date,
    time,
    duration,
    category,
    priority,
    colorId,
    emoji:          pConfig.emoji,
    description,
    start_datetime: startDt.toISOString(),
    end_datetime:   endDt.toISOString(),
    timezone:       tz,
    block_label:    block.description,
    priority_label: pConfig.label,
    category_label: CATEGORY_LABELS[category],
  };
}

export const CATEGORY_LABELS: Record<OpCategory, string> = {
  ventas:      "Ventas",
  marketing:   "Marketing",
  contenido:   "Contenido",
  inventario:  "Inventario",
  proveedores: "Proveedores",
  universidad: "Universidad",
  personal:    "Personal",
  mma:         "MMA",
  finanzas:    "Finanzas",
  operaciones: "Operaciones",
};

export const CATEGORY_ICONS: Record<OpCategory, string> = {
  ventas:      "💰",
  marketing:   "📣",
  contenido:   "🎬",
  inventario:  "📦",
  proveedores: "🤝",
  universidad: "🎓",
  personal:    "🧘",
  mma:         "🥊",
  finanzas:    "💳",
  operaciones: "⚙️",
};

// ─── Future: Calendar Intelligence API ───────────────────────
// These are stubs for future integration with Google Calendar API
// to detect free slots and avoid conflicts.

export interface CalendarSlot {
  date: string;
  time: string;
  available: boolean;
  conflictTitle?: string;
}

/**
 * [FUTURE] Find the next available slot for a given category.
 * Will query Google Calendar API to find free time windows.
 */
export async function findAvailableSlot(
  _category: OpCategory,
  _priority: TaskPriority,
  _durationMinutes: number,
): Promise<CalendarSlot> {
  // TODO: Query Google Calendar freebusy API
  // GET https://www.googleapis.com/calendar/v3/freeBusy
  // For now, return the default scheduled time
  const now  = new Date();
  const date = now.toISOString().split("T")[0];
  const time = getScheduledTime(_category, _priority);
  return { date, time, available: true };
}

/**
 * [FUTURE] Check if a time slot has conflicts.
 * Will query Google Calendar events for overlap detection.
 */
export async function detectConflict(
  _date: string,
  _time: string,
  _duration: number,
): Promise<boolean> {
  // TODO: List events in time window and check for overlaps
  return false;
}

/**
 * [FUTURE] Reorganize tasks by priority.
 * Will reorder queued tasks so critical ones get prime time slots.
 */
export function reorganizePriorities(
  tasks: Array<{ title: string; priority: TaskPriority; category: OpCategory }>,
): Array<{ title: string; priority: TaskPriority; category: OpCategory; time: string }> {
  return tasks
    .sort((a, b) => {
      const order: Record<TaskPriority, number> = { critica: 0, urgente: 1, importante: 2, normal: 3 };
      return order[a.priority] - order[b.priority];
    })
    .map((t) => ({
      ...t,
      time: getScheduledTime(t.category, t.priority),
    }));
}
