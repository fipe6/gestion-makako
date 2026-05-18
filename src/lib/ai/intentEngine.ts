import type { Product } from "@/lib/types";

// ─── Intent types ─────────────────────────────────────────────

export type IntentType =
  | "restock"        // repón / pedí más / comprá más
  | "add_stock"      // agrega / entrada / recibí
  | "remove_stock"   // resta / descuenta / quita / saca / salida
  | "register_sale"  // vendí / registrá venta / cobré
  | "create_task"    // creá tarea / recordar / agendar
  | "set_stock"      // establecé stock en X / fijá en X
  | "confirm_qty"    // user replies with just a number
  | "cancel"         // "cancelar" (not bare "no" — too ambiguous)
  | "query";         // everything else → handled by parseFreeText

export interface ParsedIntent {
  type: IntentType;
  productRef?: string;
  quantity?: number;
  taskTitle?: string;
}

// ─── Normalizer ───────────────────────────────────────────────

export function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// ─── Quantity extractor ───────────────────────────────────────
// Matches the FIRST number in the text (digits only)

export function extractQty(text: string): number | undefined {
  const m = text.match(/\b(\d+)\b/);
  if (!m) return undefined;
  const n = parseInt(m[1]);
  return isNaN(n) || n <= 0 ? undefined : n;
}

// ─── Product fuzzy finder ─────────────────────────────────────

export function findProduct(
  products: Product[],
  ref: string | undefined
): Product | undefined {
  if (!ref || !ref.trim() || products.length === 0) return undefined;

  const r = norm(ref);
  if (!r) return undefined;

  // Extract significant words (>2 chars) from the query
  const rWords = r.split(/\s+/).filter((w) => w.length > 2);

  let best: Product | null = null;
  let bestScore = 0;

  for (const p of products) {
    const pName    = norm(p.name);
    const pBrand   = norm(p.brand ?? "");
    const pCat     = norm(p.category ?? "");
    const haystack = `${pName} ${pBrand} ${pCat}`;

    let score = 0;

    // Exact or strong substring match — highest priority
    if (pName === r) { score += 20; }
    else if (pName.includes(r) || r.includes(pName)) { score += 10; }

    // Word-level matching
    for (const w of rWords) {
      if (w.length < 3) continue;
      if (pName.includes(w)) score += 3;
      else if (pBrand.includes(w)) score += 2;
      else if (pCat.includes(w)) score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  // Minimum threshold: at least 1 meaningful word matched
  return bestScore >= 1 ? (best ?? undefined) : undefined;
}

// ─── Action keyword list (used in TWO places: parser + ref cleaner) ──

const ADD_WORDS     = "agrega|agregar|anadir|entrada|entro|ingreso|ingresa|recibi|recibiste|recibio|suma|sumas|sumar";
const REMOVE_WORDS  = "resta|restar|descuenta|descontar|desconto|quita|quitar|quito|saca|sacar|saco|salida|merma|use|gaste|gasto|perdida|perdio|reduci|reduce";
const RESTOCK_WORDS = "repon|reponeme|repone|reponer|abastecer|resurtir|pedi mas|compra mas|pidele";
const SALE_WORDS    = "vendi|vendio|vende|vendiste|registra venta|registrar venta|cobre|cobro|cobrar|hacer venta|hice una venta|hizo una venta";
const TASK_WORDS    = "crea tarea|crear tarea|nueva tarea|agendar|recordar|anotar|agregar tarea|agrega tarea";
const SET_WORDS     = "establece|establecer|estableci|fija|fijar|fijo|pone el stock|pon el stock|actualiza stock|actualizar stock";

// Combined for extractProductRef
const ALL_ACTION_RE = new RegExp(
  `\\b(${[ADD_WORDS, REMOVE_WORDS, RESTOCK_WORDS, SALE_WORDS.replace(/\s/g, "\\s*"), SET_WORDS].join("|")})\\b`,
  "gi"
);

// ─── Strip action words from raw text to isolate product reference ──

function extractProductRef(raw: string): string {
  return raw
    .replace(ALL_ACTION_RE, "")          // remove action verbs
    .replace(/\b\d+\b/g, "")            // remove numbers
    .replace(/\b(de|del|la|el|las|los|un|una|unas|unos|en|por|para|al|a)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// ─── Main parser ──────────────────────────────────────────────

export function parseIntent(text: string): ParsedIntent {
  const raw = text.trim();
  const t   = norm(raw);

  // Pure number → confirm pending action
  if (/^\d+$/.test(raw.trim())) {
    return { type: "confirm_qty", quantity: parseInt(raw.trim()) };
  }

  // Cancel — only explicit "cancelar", not bare "no"
  if (/\b(cancelar|cancel|mejor no|olvidalo|olvida|stop|para|detener)\b/.test(t)) {
    return { type: "cancel" };
  }

  const qty = extractQty(t);
  const ref = extractProductRef(raw);

  // Set stock (establecé stock en X)
  if (new RegExp(`\\b(${SET_WORDS})\\b`).test(t)) {
    return { type: "set_stock", productRef: ref, quantity: qty };
  }

  // Reposición / restock
  if (new RegExp(`\\b(${RESTOCK_WORDS})\\b`).test(t)) {
    return { type: "restock", productRef: ref, quantity: qty };
  }

  // Agregar stock / entrada
  if (new RegExp(`\\b(${ADD_WORDS})\\b`).test(t)) {
    return { type: "add_stock", productRef: ref, quantity: qty };
  }

  // Descontar / restar stock
  if (new RegExp(`\\b(${REMOVE_WORDS})\\b`).test(t)) {
    return { type: "remove_stock", productRef: ref, quantity: qty };
  }

  // Registrar venta
  if (new RegExp(`\\b(${SALE_WORDS})\\b`).test(t)) {
    return { type: "register_sale", productRef: ref, quantity: qty };
  }

  // Crear tarea
  if (new RegExp(`\\b(${TASK_WORDS})\\b`).test(t)) {
    const title = raw
      .replace(/\b(crear?\s*tarea|nueva\s*tarea|agendar|recordar|anotar)[:\s]*/gi, "")
      .trim() || raw;
    return { type: "create_task", taskTitle: title };
  }

  return { type: "query" };
}

// ─── Response prompt builder ──────────────────────────────────

export function buildActionPrompt(
  intent: ParsedIntent,
  product: Product | undefined,
  products: Product[]
): string {
  const { type, productRef } = intent;
  const topList = products
    .slice(0, 6)
    .map((p) => `• ${p.name} — stock: ${p.stock} u.`)
    .join("\n");

  if (type === "restock" || type === "add_stock") {
    if (!product) {
      return `No encontré "${productRef || "ese producto"}". Tus productos:\n\n${topList}\n\nEscribí el nombre más exacto.`;
    }
    return `Encontré **${product.name}** (stock actual: ${product.stock} u.).\n\n¿Cuántas unidades querés agregar?`;
  }

  if (type === "remove_stock") {
    if (!product) {
      return `No encontré "${productRef || "ese producto"}". Tus productos:\n\n${topList}\n\nEscribí el nombre exacto.`;
    }
    return `Encontré **${product.name}** (stock actual: ${product.stock} u.).\n\n¿Cuántas unidades querés descontar?`;
  }

  if (type === "register_sale") {
    if (!product) {
      return `No encontré "${productRef || "ese producto"}". Tus productos:\n\n${topList}\n\nEscribí el nombre exacto.`;
    }
    return `Encontré **${product.name}** (stock: ${product.stock} u. · precio: $${product.salePrice.toLocaleString()}).\n\n¿Cuántas unidades vendiste?`;
  }

  if (type === "set_stock") {
    if (!product) {
      return `No encontré "${productRef || "ese producto"}". Tus productos:\n\n${topList}`;
    }
    return `Encontré **${product.name}** (stock actual: ${product.stock} u.).\n\n¿En cuántas unidades querés fijar el stock?`;
  }

  return "";
}
