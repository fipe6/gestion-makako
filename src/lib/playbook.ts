// ─── Types ────────────────────────────────────────────────────

export type PlaybookCategory =
  | "sop" | "manual" | "checklist" | "estrategia" | "proceso" | "flujo";

export interface PlaybookItem {
  id: string;
  title: string;
  content: string;        // markdown-light text
  category: PlaybookCategory;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export const PLAYBOOK_CATEGORY_LABELS: Record<PlaybookCategory, string> = {
  sop: "SOP",
  manual: "Manual",
  checklist: "Checklist",
  estrategia: "Estrategia",
  proceso: "Proceso",
  flujo: "Flujo operativo",
};

export const PLAYBOOK_CATEGORY_ICONS: Record<PlaybookCategory, string> = {
  sop: "📋", manual: "📖", checklist: "✅",
  estrategia: "🎯", proceso: "⚙️", flujo: "🔄",
};

export const PLAYBOOK_CATEGORY_COLORS: Record<PlaybookCategory, string> = {
  sop:       "text-blue-400 bg-blue-500/10 border-blue-500/20",
  manual:    "text-purple-400 bg-purple-500/10 border-purple-500/20",
  checklist: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  estrategia:"text-amber-400 bg-amber-500/10 border-amber-500/20",
  proceso:   "text-slate-400 bg-slate-500/10 border-slate-500/20",
  flujo:     "text-primary bg-primary/10 border-primary/20",
};

// ─── Storage ──────────────────────────────────────────────────

const STORAGE_KEY = "makako-playbook-v1";

export function getPlaybookItems(): PlaybookItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultItems();
    const items = JSON.parse(raw) as PlaybookItem[];
    return items.length === 0 ? getDefaultItems() : items;
  } catch {
    return getDefaultItems();
  }
}

export function savePlaybookItems(items: PlaybookItem[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function createPlaybookItem(data: Omit<PlaybookItem, "id" | "createdAt" | "updatedAt">): PlaybookItem {
  const item: PlaybookItem = {
    ...data,
    id: `pb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const items = getPlaybookItems();
  items.unshift(item);
  savePlaybookItems(items);
  return item;
}

export function updatePlaybookItem(id: string, updates: Partial<Omit<PlaybookItem, "id" | "createdAt">>): void {
  const items = getPlaybookItems();
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return;
  items[idx] = { ...items[idx], ...updates, updatedAt: new Date().toISOString() };
  savePlaybookItems(items);
}

export function deletePlaybookItem(id: string): void {
  const items = getPlaybookItems().filter((i) => i.id !== id);
  savePlaybookItems(items);
}

export function togglePin(id: string): void {
  const items = getPlaybookItems();
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return;
  items[idx] = { ...items[idx], pinned: !items[idx].pinned, updatedAt: new Date().toISOString() };
  savePlaybookItems(items);
}

// ─── Default starter items ─────────────────────────────────────

function getDefaultItems(): PlaybookItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: "pb_default_1",
      title: "Proceso de venta diaria",
      content: `# Proceso de venta diaria Makako\n\n## Pasos\n1. Registrar venta en la app\n2. Verificar stock restante\n3. Confirmar pago recibido\n4. Actualizar inventario si corresponde\n\n## Notas\n- Siempre registrar el nombre del producto exacto\n- En ventas mayoristas, agregar nota con detalle`,
      category: "proceso",
      tags: ["ventas", "diario"],
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "pb_default_2",
      title: "SOP: Reposición de stock",
      content: `# SOP: Reposición de stock\n\n## Cuándo activar\n- Stock ≤ mínimo definido por producto\n- Alerta roja en la app\n\n## Pasos\n1. Revisar alerta en Centro Operativo\n2. Contactar proveedor\n3. Confirmar precio y tiempo de entrega\n4. Crear orden en la app (Inventario > Tránsito)\n5. Actualizar stock al recibir\n\n## Proveedores frecuentes\n- Agregar aquí los contactos de tus proveedores`,
      category: "sop",
      tags: ["stock", "proveedores"],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "pb_default_3",
      title: "Checklist semanal",
      content: `# Checklist semanal Makako\n\n## Lunes\n- [ ] Revisar stock crítico\n- [ ] Planificar contenido de la semana\n- [ ] Revisar metas semanales\n\n## Durante la semana\n- [ ] Registrar todas las ventas el mismo día\n- [ ] Publicar reels según plan\n- [ ] Responder consultas y pedidos\n\n## Viernes\n- [ ] Revisar KPIs de la semana\n- [ ] Ajustar plan si es necesario\n- [ ] Preparar pedidos de reposición`,
      category: "checklist",
      tags: ["semanal", "operaciones"],
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "pb_default_4",
      title: "Estrategia de contenido",
      content: `# Estrategia de contenido Makako\n\n## Objetivo\n- Meta semanal de reels/videos\n- Enfocado en ventas de productos\n\n## Tipos de contenido\n1. **Resultados de clientes** — testimonios y fotos\n2. **Educativo** — beneficios de los suplementos\n3. **Producto** — características y diferencial\n4. **Detrás de escena** — proceso, autenticidad\n5. **Oferta / promo** — ventas directas\n\n## Frecuencia sugerida\n- 1 reel de resultados por semana\n- 2 reels educativos por semana\n- 1 reel de producto nuevo o top seller`,
      category: "estrategia",
      tags: ["contenido", "redes"],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
