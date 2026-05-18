import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, getCurrentDate } from "@/lib/utils";
import { buildContext } from "@/lib/ai/contextManager";
import {
  askAI, makeUserMessage, parseFreeText, QUICK_QUESTIONS,
  type AIMessage, type QuestionId,
} from "@/lib/ai/aiService";
import { generateInsights, getSystemHealthLabel } from "@/lib/ai/analyticsEngine";
import { URGENCY_LABELS, URGENCY_COLORS, CATEGORY_LABELS } from "@/lib/ai/recommendationEngine";
import { parseIntent, findProduct, buildActionPrompt, extractQty } from "@/lib/ai/intentEngine";
import {
  triggerMakeWebhook, getMakeWebhook,
  buildScheduledEventPayload, buildSaleNotificationPayload, buildRestockAlertPayload,
} from "@/lib/makeWebhook";
import { scheduleTask, CATEGORY_ICONS } from "@/lib/calendarScheduler";
import type { Product } from "@/lib/types";
import { Brain, ChevronRight, Sparkles, ArrowUpRight, Clock, Send, CheckCircle2, XCircle, Zap } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────

type ActionType = "restock" | "add_stock" | "remove_stock" | "register_sale" | "create_task" | "set_stock";

interface PendingAction {
  type: ActionType;
  productId?: string;    // store by ID — never stale
  quantity?: number;
  taskTitle?: string;
  step: "awaiting_product" | "awaiting_qty" | "ready";
}

interface ExtMessage extends AIMessage {
  actionBadge?: { success: boolean; label: string };
}

// ─── Helpers ─────────────────────────────────────────────────

const GREETING = (() => {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
})();

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

function todayStr(): string {
  return new Date().toISOString().split("T")[0];
}

// Extract first positive integer from any text (handles "5 por favor", "10 gramos", etc.)
function extractNumberFromText(text: string): number | undefined {
  const m = text.trim().match(/\b(\d+)\b/);
  if (!m) return undefined;
  const n = parseInt(m[1]);
  return n > 0 ? n : undefined;
}

const ACTION_VERBS: Record<ActionType, string> = {
  restock:       "reponer",
  add_stock:     "agregar stock a",
  remove_stock:  "descontar stock de",
  register_sale: "registrar venta de",
  create_task:   "crear tarea",
  set_stock:     "fijar stock de",
};

// ─── Component ────────────────────────────────────────────────

export default function Asistente() {
  usePageTracking("asistente", "Asistente IA");
  const store = useStore();
  const { products, sales, goals, tasks, movements, addMovement, addSale, addTask, updateProduct } = store;

  const [messages, setMessages]   = useState<ExtMessage[]>([]);
  const [thinking, setThinking]   = useState(false);
  const [inputText, setInputText] = useState("");
  const [pending, setPending]     = useState<PendingAction | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef  = useRef<HTMLInputElement>(null);

  const ctx = useMemo(
    () => buildContext(products, sales, goals, tasks, movements),
    [products, sales, goals, tasks, movements]
  );
  const health   = getSystemHealthLabel(ctx.systemScore);
  const insights = useMemo(() => generateInsights(ctx).slice(0, 3), [ctx]);

  // Welcome message — only once on mount
  useEffect(() => {
    setMessages([{
      id: "welcome",
      role: "assistant",
      content: `${GREETING}. Soy tu asistente operativo de Makako.\n\nScore del negocio hoy: ${ctx.systemScore}/100 ${health.emoji}\n\nPuedo consultar y ejecutar directamente:\n• "repón 5 Creatina Grizzly"\n• "resta 3 proteínas"\n• "vendí 2 BCAA"\n• "agrega 10 pre entreno"\n• "¿qué stock está bajo?"`,
      metrics: [
        { label: "Mes actual",    value: fmt(ctx.monthRevenue), color: "text-emerald-400" },
        { label: "Stock OK",      value: String(ctx.totalProducts - ctx.outOfStock.length - ctx.criticalStock.length) },
        { label: "Metas activas", value: String(ctx.activeGoals) },
        { label: "Tareas hoy",    value: String(ctx.todayTasks) },
      ],
      timestamp: new Date().toISOString(),
    }]);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  // ── Append AI message ────────────────────────────────────────

  function addAI(msg: Omit<ExtMessage, "id" | "role" | "timestamp">) {
    setMessages((prev) => [
      ...prev,
      { ...msg, id: `ai_${Date.now()}_${Math.random()}`, role: "assistant", timestamp: new Date().toISOString() },
    ]);
  }

  // ── Action executor ──────────────────────────────────────────
  // Always fetches the LATEST product from the store (never stale)

  const executeAction = useCallback(async (action: PendingAction): Promise<Omit<ExtMessage, "id" | "role" | "timestamp">> => {

    // ── Create task ─────────────────────────────────────────
    if (action.type === "create_task") {
      if (!action.taskTitle) return { content: "No pude identificar el título de la tarea. Intentá de nuevo." };

      // Schedule intelligently based on title keywords
      const scheduled = scheduleTask(action.taskTitle, "normal", todayStr());

      await addTask({
        title: action.taskTitle,
        description: scheduled.description,
        priority: "normal",
        category: scheduled.category,
        date: scheduled.date,
        time: scheduled.time,
        estimatedMinutes: scheduled.duration,
        status: "pendiente",
        origin: "manual",
        sourceAlertId: "",
        sourceAlertType: "",
        calendarEventId: "",
        calendarSynced: false,
        notes: `Creada desde Asistente IA · ${scheduled.block_label}`,
      });

      // Fire Make.com webhook with full scheduled payload
      let makeNote = "";
      const calWebhook = getMakeWebhook("create_task_event");
      if (calWebhook) {
        const mkResult = await triggerMakeWebhook(
          "create_task_event",
          buildScheduledEventPayload(scheduled)
        );
        makeNote = mkResult.success
          ? "\n📅 Agendado en Google Calendar."
          : `\n⚠️ Calendar no sincronizado (verificá Make.com).`;
      }

      const catIcon = CATEGORY_ICONS[scheduled.category] ?? "⚙️";
      return {
        content: `✅ Tarea creada y agendada.\n\n**${action.taskTitle}**\n${catIcon} ${scheduled.category_label} · ${scheduled.time} · ${scheduled.duration} min${makeNote}`,
        actionBadge: { success: true, label: `${scheduled.time} — ${scheduled.duration} min` },
        metrics: [
          { label: "Horario",    value: scheduled.time,                                  color: "text-primary" },
          { label: "Duración",   value: `${scheduled.duration} min` },
          { label: "Categoría",  value: `${catIcon} ${scheduled.category_label}` },
          { label: "Bloque",     value: scheduled.block_label.split("·")[0].trim(), },
        ],
      };
    }

    // ── All stock/sale operations need a product ─────────────
    const product = action.productId
      ? products.find((p) => p.id === action.productId)
      : undefined;

    if (!product) {
      return {
        content: "No pude encontrar el producto. Es posible que haya sido eliminado. Intentá de nuevo.",
        actionBadge: { success: false, label: "Producto no encontrado" },
      };
    }

    const qty = action.quantity ?? 1;

    // ── Agregar stock (restock / add_stock) ──────────────────
    if (action.type === "restock" || action.type === "add_stock") {
      await addMovement({
        productId: product.id,
        type: "entrada",
        quantity: qty,
        notes: action.type === "restock" ? "Reposición vía Asistente IA" : "Entrada vía Asistente IA",
      });
      const newStock = product.stock + qty;

      // Fire restock alert to Make.com if configured
      let makeNote = "";
      if (action.type === "restock" && getMakeWebhook("restock_alert")) {
        const mkResult = await triggerMakeWebhook(
          "restock_alert",
          buildRestockAlertPayload({
            product_name: product.name,
            product_id: product.id,
            current_stock: newStock,
            min_stock: product.minStock,
            quantity: qty,
          })
        );
        makeNote = mkResult.success ? "\n📬 Alerta de reposición enviada." : "";
      }

      return {
        content: `✅ Stock actualizado — ${product.name}\n+${qty} u. ingresadas · Stock nuevo: ${newStock} u.${makeNote}`,
        actionBadge: { success: true, label: `+${qty} u. en stock` },
        metrics: [
          { label: "Stock anterior", value: `${product.stock} u.` },
          { label: "Agregado",       value: `+${qty} u.`, color: "text-emerald-400" },
          { label: "Stock nuevo",    value: `${newStock} u.`, color: "text-primary" },
          { label: "Mínimo",         value: `${product.minStock} u.` },
        ],
      };
    }

    // ── Descontar stock ──────────────────────────────────────
    if (action.type === "remove_stock") {
      if (product.stock <= 0) {
        return {
          content: `⚠️ **${product.name}** ya está en stock 0. No se puede descontar.`,
          actionBadge: { success: false, label: "Stock ya en 0" },
        };
      }
      if (product.stock < qty) {
        return {
          content: `⚠️ **${product.name}** tiene solo ${product.stock} u. disponibles, no ${qty}.\n\nEscribí "${product.stock}" para descontar todo el stock, o un número menor.`,
          actionBadge: { success: false, label: "Stock insuficiente" },
        };
      }
      await addMovement({
        productId: product.id,
        type: "salida",
        quantity: qty,
        notes: "Ajuste vía Asistente IA",
      });
      const newStock = product.stock - qty;
      const stockColor = newStock <= product.minStock ? "text-amber-400" : "text-primary";
      const warning = newStock <= product.minStock ? `\n\n⚠️ Stock por debajo del mínimo (${product.minStock} u.)` : "";
      return {
        content: `✅ Stock descontado — ${product.name}\n-${qty} u. · Stock restante: ${newStock} u.${warning}`,
        actionBadge: { success: true, label: `-${qty} u. de stock` },
        metrics: [
          { label: "Stock anterior", value: `${product.stock} u.` },
          { label: "Descontado",     value: `-${qty} u.`, color: "text-red-400" },
          { label: "Stock nuevo",    value: `${newStock} u.`, color: stockColor },
          { label: "Mínimo",         value: `${product.minStock} u.` },
        ],
      };
    }

    // ── Fijar stock ──────────────────────────────────────────
    if (action.type === "set_stock") {
      const diff = qty - product.stock;
      if (diff === 0) {
        return { content: `**${product.name}** ya tiene exactamente ${qty} u. de stock. Sin cambios.` };
      }
      if (diff > 0) {
        await addMovement({
          productId: product.id,
          type: "entrada",
          quantity: diff,
          notes: `Ajuste manual a ${qty} u. vía Asistente IA`,
        });
      } else {
        await addMovement({
          productId: product.id,
          type: "salida",
          quantity: Math.abs(diff),
          notes: `Ajuste manual a ${qty} u. vía Asistente IA`,
        });
      }
      return {
        content: `✅ Stock fijado — ${product.name}\nAnterior: ${product.stock} u. → Nuevo: ${qty} u. (${diff > 0 ? `+${diff}` : diff} u.)`,
        actionBadge: { success: true, label: `Stock fijado en ${qty} u.` },
        metrics: [
          { label: "Stock anterior", value: `${product.stock} u.` },
          { label: "Cambio",         value: `${diff > 0 ? "+" : ""}${diff} u.`, color: diff > 0 ? "text-emerald-400" : "text-red-400" },
          { label: "Stock nuevo",    value: `${qty} u.`, color: "text-primary" },
        ],
      };
    }

    // ── Registrar venta ──────────────────────────────────────
    if (action.type === "register_sale") {
      if (product.stock < qty) {
        return {
          content: `⚠️ Stock insuficiente para registrar la venta.\n\n**${product.name}** tiene solo ${product.stock} u. disponibles.\n\nEscribí "${product.stock}" para vender todo el stock disponible, o un número menor.`,
          actionBadge: { success: false, label: "Stock insuficiente" },
        };
      }
      const result = await addSale({
        productId: product.id,
        quantity: qty,
        salePrice: product.salePrice,
        paymentMethod: "efectivo",
        date: getCurrentDate(),
      });
      if (!result.success) {
        return {
          content: `⚠️ No se pudo registrar la venta: ${result.error}`,
          actionBadge: { success: false, label: "Error en venta" },
        };
      }
      const revenue  = product.salePrice * qty;
      const newStock = product.stock - qty;
      const warning  = newStock <= product.minStock && newStock > 0
        ? `\n\n⚠️ Stock bajo mínimo (${product.minStock} u.) — considerá reponer pronto.`
        : newStock === 0
        ? `\n\n🔴 Producto agotado — se creó una tarea de reposición automáticamente.`
        : "";

      // Fire sale notification to Make.com if configured
      let makeNote = "";
      if (getMakeWebhook("sale_notification")) {
        const mkResult = await triggerMakeWebhook(
          "sale_notification",
          buildSaleNotificationPayload({
            product_name: product.name,
            quantity: qty,
            unit_price: product.salePrice,
            total: revenue,
            payment_method: "efectivo",
          })
        );
        makeNote = mkResult.success ? "\n📬 Notificación enviada." : "";
      }

      return {
        content: `✅ Venta registrada — ${product.name}\n${qty} u. · ${fmt(revenue)} · Stock restante: ${newStock} u.${warning}${makeNote}`,
        actionBadge: { success: true, label: `${fmt(revenue)} registrado` },
        metrics: [
          { label: "Ingreso",         value: fmt(revenue), color: "text-emerald-400" },
          { label: "Unidades",        value: `${qty} u.` },
          { label: "Precio unitario", value: fmt(product.salePrice) },
          { label: "Stock restante",  value: `${newStock} u.`, color: newStock <= product.minStock ? "text-amber-400" : undefined },
        ],
      };
    }

    return { content: "Acción no reconocida. Intentá de nuevo." };
  }, [products, addMovement, addSale, addTask]);

  // ── Message processor ────────────────────────────────────────

  async function processMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;

    const userMsg: ExtMessage = {
      id: `user_${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setThinking(true);

    await new Promise((r) => setTimeout(r, 400 + Math.random() * 250));

    try {
      const intent = parseIntent(trimmed);

      // ── 1. Cancel ──────────────────────────────────────────
      if (intent.type === "cancel") {
        setPending(null);
        addAI({ content: "Acción cancelada. ¿En qué más puedo ayudarte?" });
        setThinking(false);
        return;
      }

      // ── 2. Pure number → complete pending action ───────────
      if (intent.type === "confirm_qty" && pending) {
        const qty = intent.quantity!;
        if (pending.step === "awaiting_product") {
          // Number without product context — can't act
          addAI({ content: `Recibí el número ${qty}. ¿Para qué producto querés ${ACTION_VERBS[pending.type]}?` });
          setThinking(false);
          return;
        }
        // Has product — execute
        const action: PendingAction = { ...pending, quantity: qty, step: "ready" };
        setPending(null);
        const result = await executeAction(action);
        addAI(result);
        setThinking(false);
        return;
      }

      // ── 3. Pending action: user types text with a number ───
      // e.g. "5 gramos", "10 por favor", "dame 3" while awaiting qty
      if (pending && pending.step === "awaiting_qty" && pending.productId) {
        const numInText = extractNumberFromText(trimmed);
        if (numInText !== undefined && intent.type !== "query") {
          // New operational intent overrides old pending (user changed their mind)
        } else if (numInText !== undefined) {
          // Has number → execute pending action
          const action: PendingAction = { ...pending, quantity: numInText, step: "ready" };
          setPending(null);
          const result = await executeAction(action);
          addAI(result);
          setThinking(false);
          return;
        }
      }

      // ── 4. Pending action: user provides product name ──────
      if (pending && pending.step === "awaiting_product" && intent.type === "query") {
        const product = findProduct(products, trimmed);
        if (product) {
          const prompt = buildActionPrompt(
            { type: pending.type, productRef: trimmed },
            product,
            products
          );
          setPending({ ...pending, productId: product.id, step: "awaiting_qty" });
          addAI({ content: prompt || `Encontré **${product.name}** (stock: ${product.stock} u.).\n\n¿Cuántas unidades?` });
          setThinking(false);
          return;
        }
      }

      // ── 5. Operational intent ──────────────────────────────
      if (intent.type !== "query" && intent.type !== "confirm_qty") {

        // Create task — no product needed
        if (intent.type === "create_task") {
          setPending(null);
          const result = await executeAction({
            type: "create_task",
            taskTitle: intent.taskTitle ?? trimmed,
            step: "ready",
          });
          addAI(result);
          setThinking(false);
          return;
        }

        // Find product from intent ref
        const product = findProduct(products, intent.productRef);

        // Product found AND quantity provided → execute immediately
        if (product && intent.quantity !== undefined) {
          setPending(null);
          const result = await executeAction({
            type: intent.type as ActionType,
            productId: product.id,
            quantity: intent.quantity,
            step: "ready",
          });
          addAI(result);
          setThinking(false);
          return;
        }

        // Product found but no quantity → ask for qty
        if (product && intent.quantity === undefined) {
          const prompt = buildActionPrompt(intent, product, products);
          setPending({ type: intent.type as ActionType, productId: product.id, step: "awaiting_qty" });
          addAI({ content: prompt || `Encontré **${product.name}**. ¿Cuántas unidades?` });
          setThinking(false);
          return;
        }

        // No product found → ask which product
        if (products.length === 0) {
          addAI({ content: "No tenés productos cargados. Andá a **Inventario** para agregar tus primeros productos." });
          setThinking(false);
          return;
        }

        const prompt = buildActionPrompt(intent, undefined, products);
        setPending({ type: intent.type as ActionType, step: "awaiting_product" });
        addAI({ content: prompt });
        setThinking(false);
        return;
      }

      // ── 6. Regular query ───────────────────────────────────
      setPending(null);
      const qid = parseFreeText(trimmed);
      if (qid) {
        addAI(askAI(qid, ctx));
      } else {
        addAI({
          content: `Puedo ayudarte con:\n\n📊 **Consultas**: "¿cómo voy este mes?" · "¿qué priorizo hoy?"\n📦 **Inventario**: "repón 5 Creatina" · "resta 3 BCAA" · "agrega 10 proteínas"\n💰 **Ventas**: "vendí 2 pre entreno"\n✅ **Tareas**: "creá tarea: contactar proveedor"\n\n¿Qué necesitás?`,
        });
      }

    } catch (err) {
      console.error("[Asistente]", err);
      addAI({ content: "Ocurrió un error inesperado. Intentá de nuevo." });
    }

    setThinking(false);
  }

  // ── Event handlers ───────────────────────────────────────────

  function dispatchQuestion(qid: QuestionId) {
    if (thinking) return;
    setMessages((prev) => [...prev, makeUserMessage(qid) as ExtMessage]);
    setThinking(true);
    setTimeout(() => {
      addAI(askAI(qid, ctx));
      setThinking(false);
    }, 400 + Math.random() * 250);
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || thinking) return;
    setInputText("");
    processMessage(text);
  }

  // ─── Render ───────────────────────────────────────────────────

  // Resolve product name for pending indicator
  const pendingProductName = pending?.productId
    ? products.find((p) => p.id === pending.productId)?.name
    : undefined;

  return (
    <div className="flex flex-col h-screen pb-16 overflow-hidden">

      {/* ── Header ──────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 pt-5 pb-3 border-b border-border/50 bg-background">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <Brain size={20} className="text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold tracking-tight">Asistente IA</h1>
            <p className="text-[11px] text-muted-foreground truncate">
              {pending
                ? pending.step === "awaiting_product"
                  ? `⏳ ${ACTION_VERBS[pending.type]} — ¿qué producto?`
                  : pendingProductName
                    ? `⏳ ${ACTION_VERBS[pending.type]} ${pendingProductName} — ¿cuántas unidades?`
                    : `⏳ Esperando cantidad...`
                : "Motor de decisiones · análisis y acciones en tiempo real"}
            </p>
          </div>
          <div className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex-shrink-0",
            ctx.systemScore >= 80 ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
            : ctx.systemScore >= 60 ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
            : "bg-red-500/10 border-red-500/20 text-red-400"
          )}>
            <Sparkles size={10} />
            {ctx.systemScore}/100
          </div>
        </div>

        {/* Insight chips */}
        {insights.length > 0 && (
          <div className="flex gap-2 mt-3 overflow-x-auto pb-1 no-scrollbar">
            {insights.map((ins) => (
              <div key={ins.id} className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 bg-secondary border border-border rounded-xl">
                <span className="text-xs">{ins.impact === "alto" ? "🔴" : ins.impact === "medio" ? "🟡" : "🟢"}</span>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">{ins.headline}</span>
              </div>
            ))}
          </div>
        )}

        {/* Pending action bar */}
        {pending && (
          <div className="mt-2 flex items-center justify-between px-3 py-2 bg-primary/5 border border-primary/20 rounded-xl">
            <div className="flex items-center gap-2 min-w-0">
              <Zap size={12} className="text-primary flex-shrink-0" />
              <span className="text-[11px] text-primary font-medium truncate">
                {pending.step === "awaiting_product"
                  ? `${ACTION_VERBS[pending.type]}: ¿qué producto?`
                  : `${ACTION_VERBS[pending.type]} ${pendingProductName ?? "..."}: ¿cuántas unidades?`}
              </span>
            </div>
            <button
              onClick={() => setPending(null)}
              className="text-[10px] text-muted-foreground hover:text-red-400 transition-colors ml-2 flex-shrink-0"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>

      {/* ── Messages ────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <ChatBubble key={msg.id} msg={msg} />
        ))}

        {thinking && (
          <div className="flex items-end gap-2">
            <div className="w-8 h-8 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <Brain size={14} className="text-primary" />
            </div>
            <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex items-center gap-1.5">
                {[0, 150, 300].map((d) => (
                  <div key={d} className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* ── Quick pills ──────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 py-2 border-t border-border/30 bg-background/80 backdrop-blur-sm">
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q.id}
              onClick={() => dispatchQuestion(q.id)}
              disabled={thinking}
              className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 bg-secondary border border-border rounded-2xl text-xs text-muted-foreground hover:border-primary/30 hover:text-foreground active:scale-95 transition-all disabled:opacity-40"
            >
              <span>{q.icon}</span>
              <span className="whitespace-nowrap">{q.shortLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Input bar ────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 py-3 border-t border-border/40 bg-background">
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              pending
                ? pending.step === "awaiting_product"
                  ? "Nombre del producto..."
                  : `¿Cuántas unidades de ${pendingProductName?.split(" ")[0] ?? "ese producto"}?`
                : "Resta 3 · repón 5 · vendí 2 · ¿cómo voy?..."
            }
            disabled={thinking}
            className="flex-1 bg-secondary border border-border rounded-2xl px-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 transition-all"
          />
          <button
            type="submit"
            disabled={thinking || !inputText.trim()}
            className="w-10 h-10 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0 disabled:opacity-35 active:scale-90 transition-all"
          >
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  );
}

// ── Chat Bubble ───────────────────────────────────────────────

function ChatBubble({ msg }: { msg: ExtMessage }) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] bg-primary text-primary-foreground rounded-2xl rounded-br-sm px-4 py-2.5">
          <p className="text-sm font-medium leading-snug">{msg.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-end gap-2">
      <div className="w-8 h-8 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 mb-0.5">
        <Brain size={14} className="text-primary" />
      </div>
      <div className="flex-1 space-y-2 min-w-0">

        {msg.actionBadge && (
          <div className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border w-fit text-xs font-semibold",
            msg.actionBadge.success
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
              : "bg-red-500/10 border-red-500/20 text-red-400"
          )}>
            {msg.actionBadge.success ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
            {msg.actionBadge.label}
          </div>
        )}

        <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-4 py-3">
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{msg.content}</p>
        </div>

        {msg.metrics && msg.metrics.length > 0 && (
          <div className={cn(
            "grid gap-2",
            msg.metrics.length >= 4 ? "grid-cols-4"
            : msg.metrics.length === 3 ? "grid-cols-3"
            : "grid-cols-2"
          )}>
            {msg.metrics.map((m, i) => (
              <div key={i} className="bg-card border border-border rounded-xl px-2 py-2.5 text-center">
                <p className={cn("text-sm font-bold leading-tight", m.color ?? "text-foreground")}>{m.value}</p>
                <p className="text-[9px] text-muted-foreground mt-0.5 leading-tight">{m.label}</p>
                {m.sub && <p className="text-[9px] text-muted-foreground/60 mt-0.5">{m.sub}</p>}
              </div>
            ))}
          </div>
        )}

        {msg.insights && msg.insights.length > 0 && (
          <div className="space-y-1.5">
            {msg.insights.map((ins) => (
              <a key={ins.id} href={ins.actionHref ?? "#"} className="flex items-center gap-3 bg-card border border-border rounded-xl px-3 py-2.5 hover:border-primary/20 transition-all">
                <span className="text-base flex-shrink-0">{ins.impact === "alto" ? "🔴" : "🟡"}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold leading-tight">{ins.headline}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">{ins.body}</p>
                </div>
                <ChevronRight size={12} className="text-muted-foreground flex-shrink-0" />
              </a>
            ))}
          </div>
        )}

        {msg.recommendations && msg.recommendations.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide px-1">Acciones sugeridas</p>
            {msg.recommendations.map((rec) => (
              <a key={rec.id} href={rec.actionHref} className="flex items-start gap-3 bg-card border border-border rounded-xl px-3 py-2.5 hover:border-primary/20 transition-all active:scale-[0.98]">
                <span className="text-base flex-shrink-0 mt-0.5">{rec.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold">{rec.title}</p>
                  <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">{rec.body}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={cn("text-[9px] font-semibold", URGENCY_COLORS[rec.urgency])}>{URGENCY_LABELS[rec.urgency]}</span>
                    <span className="text-[9px] text-muted-foreground/40">·</span>
                    <span className="text-[9px] text-muted-foreground">{CATEGORY_LABELS[rec.category]}</span>
                  </div>
                </div>
                <ArrowUpRight size={12} className="text-primary flex-shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        )}

        <p className="text-[9px] text-muted-foreground/40 pl-1 flex items-center gap-1">
          <Clock size={8} />
          {new Date(msg.timestamp).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
    </div>
  );
}
