import { useState, useEffect, useCallback } from "react";
import { supabase, isSupabaseConfigured } from "./supabase";
import type {
  Product, InventoryMovement, TransitOrder, Sale, Goal, Task,
  MovementType, TransitStatus, PaymentMethod, GoalStatus, TaskStatus,
} from "./types";
import { generateId, getCurrentDate } from "./utils";

const LS_KEY = "makako-inventory-v4";

interface LocalState {
  products: Product[];
  movements: InventoryMovement[];
  transitOrders: TransitOrder[];
  sales: Sale[];
  goals: Goal[];
  tasks: Task[];
}

function loadLocal(): LocalState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { products: [], movements: [], transitOrders: [], sales: [], goals: [], tasks: [] };
}

function saveLocal(state: LocalState) {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}

let globalState: LocalState = loadLocal();
const listeners = new Set<() => void>();
function notify() { listeners.forEach((fn) => fn()); }

// ── Global sync flag — survives component remounts ────────────
let globalSynced = false;
let globalLoading = false;

async function syncFromSupabase() {
  if (!isSupabaseConfigured || !supabase || globalSynced || globalLoading) return;
  globalLoading = true;
  notify();
  try {
    const [p, m, t, s, g, tk] = await Promise.all([
      supabase.from("products").select("*").order("created_at", { ascending: true }),
      supabase.from("inventory_movements").select("*").order("created_at", { ascending: false }),
      supabase.from("transit_orders").select("*").order("created_at", { ascending: false }),
      supabase.from("sales").select("*").order("created_at", { ascending: false }),
      supabase.from("goals").select("*").order("created_at", { ascending: false }),
      supabase.from("tasks").select("*").order("created_at", { ascending: false }),
    ]);
    // Only overwrite if at least one table returned data without errors
    if (!p.error) {
      globalState = {
        products:      (p.data  ?? []).map(mapProduct),
        movements:     (m.data  ?? []).map(mapMovement),
        transitOrders: (t.data  ?? []).map(mapTransit),
        sales:         (s.data  ?? []).map(mapSale),
        goals:         (g.data  ?? []).map(mapGoal),
        tasks:         (tk.data ?? []).map(mapTask),
      };
      saveLocal(globalState);
    }
    globalSynced = true;
  } catch {
    // Supabase unreachable — keep localStorage data
  } finally {
    globalLoading = false;
    notify();
  }
}

// Kick off sync as soon as module loads (if configured)
if (isSupabaseConfigured) syncFromSupabase();

export function useStore() {
  const [, rerender] = useState(0);

  useEffect(() => {
    const fn = () => rerender((n) => n + 1);
    listeners.add(fn);
    // If not yet synced, trigger sync (handles cold-start)
    if (!globalSynced && !globalLoading) syncFromSupabase();
    return () => { listeners.delete(fn); };
  }, []);

  // ─── Products ────────────────────────────────────────────────
  const addProduct = useCallback(async (data: Omit<Product, "id" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString();
    const product: Product = { ...data, id: generateId(), createdAt: now, updatedAt: now };
    // Save locally FIRST so it appears immediately
    globalState = { ...globalState, products: [...globalState.products, product] };
    saveLocal(globalState); notify();
    // Then try to persist to Supabase (best-effort)
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: row, error } = await supabase.from("products").insert(toDbProduct(product)).select().single();
        if (error) {
          console.warn("[store] addProduct Supabase error:", error.message);
        } else if (row) {
          // Update local id to match DB id and re-save
          globalState = {
            ...globalState,
            products: globalState.products.map((p) => p.id === product.id ? { ...p, id: row.id } : p),
          };
          product.id = row.id;
          saveLocal(globalState); notify();
        }
      } catch (err) {
        console.warn("[store] addProduct network error:", err);
      }
    }
    return product;
  }, []);

  const updateProduct = useCallback(async (id: string, updates: Partial<Product>) => {
    const now = new Date().toISOString();
    // Update local state immediately
    globalState = { ...globalState, products: globalState.products.map((p) => p.id === id ? { ...p, ...updates, updatedAt: now } : p) };
    saveLocal(globalState); notify();
    // Persist to Supabase
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from("products").update({ ...toDbProductPartial(updates), updated_at: now }).eq("id", id);
      } catch (err) {
        console.warn("[store] updateProduct error:", err);
      }
    }
  }, []);

  const deleteProduct = useCallback(async (id: string) => {
    if (isSupabaseConfigured && supabase) await supabase.from("products").delete().eq("id", id);
    globalState = { ...globalState, products: globalState.products.filter((p) => p.id !== id) };
    saveLocal(globalState); notify();
  }, []);

  // ─── Movements ───────────────────────────────────────────────
  const addMovement = useCallback(async (data: {
    productId: string; type: MovementType; quantity: number; notes: string; date?: string;
  }) => {
    const product = globalState.products.find((p) => p.id === data.productId);
    const now = new Date().toISOString();
    const movement: InventoryMovement = {
      id: generateId(), productId: data.productId, productName: product?.name ?? "",
      type: data.type, quantity: data.quantity, notes: data.notes,
      date: data.date ?? getCurrentDate(), createdAt: now,
    };
    const stockDelta = data.type === "entrada" ? data.quantity :
      (data.type === "venta" || data.type === "salida" || data.type === "merma") ? -data.quantity : 0;

    if (isSupabaseConfigured && supabase) {
      const { data: row } = await supabase.from("inventory_movements").insert(toDbMovement(movement)).select().single();
      if (row) movement.id = row.id;
      if (stockDelta !== 0 && product)
        await supabase.from("products").update({ stock: Math.max(0, product.stock + stockDelta), updated_at: now }).eq("id", data.productId);
    }
    globalState = {
      ...globalState,
      movements: [movement, ...globalState.movements],
      products: stockDelta !== 0
        ? globalState.products.map((p) => p.id === data.productId ? { ...p, stock: Math.max(0, p.stock + stockDelta), updatedAt: now } : p)
        : globalState.products,
    };
    saveLocal(globalState); notify();
  }, []);

  const deleteMovement = useCallback(async (id: string) => {
    if (isSupabaseConfigured && supabase) await supabase.from("inventory_movements").delete().eq("id", id);
    globalState = { ...globalState, movements: globalState.movements.filter((m) => m.id !== id) };
    saveLocal(globalState); notify();
  }, []);

  // ─── Sales ───────────────────────────────────────────────────
  const addSale = useCallback(async (data: {
    productId: string; quantity: number; salePrice: number; paymentMethod: PaymentMethod; date?: string;
  }): Promise<{ success: boolean; error?: string; sale?: Sale }> => {
    const product = globalState.products.find((p) => p.id === data.productId);
    if (!product) return { success: false, error: "Producto no encontrado" };
    if (product.stock < data.quantity) return { success: false, error: `Stock insuficiente. Disponible: ${product.stock} unidades` };

    const now = new Date().toISOString();
    const today = data.date ?? getCurrentDate();
    const totalRevenue = data.salePrice * data.quantity;
    const totalCost = product.costPrice * data.quantity;
    const sale: Sale = {
      id: generateId(), productId: data.productId, productName: product.name,
      quantity: data.quantity, salePrice: data.salePrice, costPrice: product.costPrice,
      totalRevenue, totalCost, profit: totalRevenue - totalCost,
      paymentMethod: data.paymentMethod, date: today, createdAt: now,
    };
    const movement: InventoryMovement = {
      id: generateId(), productId: data.productId, productName: product.name,
      type: "venta", quantity: data.quantity, notes: `Venta — ${data.paymentMethod}`,
      date: today, createdAt: now,
    };
    const newStock = product.stock - data.quantity;

    if (isSupabaseConfigured && supabase) {
      const [saleRes, movRes] = await Promise.all([
        supabase.from("sales").insert(toDbSale(sale)).select().single(),
        supabase.from("inventory_movements").insert(toDbMovement(movement)).select().single(),
      ]);
      if (saleRes.data) sale.id = saleRes.data.id;
      if (movRes.data) movement.id = movRes.data.id;
      await supabase.from("products").update({ stock: newStock, updated_at: now }).eq("id", data.productId);
    }
    const updatedSales = [sale, ...globalState.sales];
    globalState = {
      ...globalState,
      sales: updatedSales,
      movements: [movement, ...globalState.movements],
      products: globalState.products.map((p) => p.id === data.productId ? { ...p, stock: newStock, updatedAt: now } : p),
    };

    // ── Auto-track sales goals ────────────────────────────────
    const currentMonth = today.slice(0, 7); // YYYY-MM
    const monthlyRevenue = updatedSales
      .filter((s) => s.date.startsWith(currentMonth))
      .reduce((acc, s) => acc + s.totalRevenue, 0);

    const salesGoals = globalState.goals.filter(
      (g) => g.autoTrack && g.category === "ventas" && g.unit !== "unidades"
    );
    if (salesGoals.length > 0) {
      const goalUpdates = salesGoals.map((g) => ({ ...g, currentValue: monthlyRevenue, updatedAt: now }));
      globalState = { ...globalState, goals: globalState.goals.map((g) => {
        const updated = goalUpdates.find((u) => u.id === g.id);
        return updated ?? g;
      })};
      if (isSupabaseConfigured && supabase) {
        await Promise.all(salesGoals.map((g) =>
          supabase!.from("goals").update({ current_value: monthlyRevenue, updated_at: now }).eq("id", g.id)
        ));
      }
    }

    // ── Post-sale auto-task: if product is now out of stock, create critical restock task ──
    if (newStock === 0) {
      const alertId = `auto-agotado-${data.productId}`;
      const recentExists = globalState.tasks.some(
        (t) => t.sourceAlertId === alertId && new Date(t.createdAt) > new Date(Date.now() - 24 * 60 * 60 * 1000)
      );
      if (!recentExists) {
        const autoTask: Task = {
          id: generateId(),
          title: `Reponer ${product.name} — stock agotado`,
          description: `El producto quedó sin stock después de la venta registrada el ${today}. Contactar proveedor.`,
          priority: "critica",
          category: "inventario",
          date: today,
          time: "",
          estimatedMinutes: 30,
          status: "pendiente",
          origin: "automatico",
          sourceAlertId: alertId,
          sourceAlertType: "producto_agotado",
          calendarEventId: "",
          calendarSynced: false,
          notes: `Auto-generada: ${product.name} llegó a stock 0`,
          createdAt: now,
          updatedAt: now,
        };
        globalState = { ...globalState, tasks: [autoTask, ...globalState.tasks] };
        if (isSupabaseConfigured && supabase) {
          await supabase.from("tasks").insert(toDbTask(autoTask));
        }
      }
    }

    saveLocal(globalState); notify();
    return { success: true, sale };
  }, []);

  const deleteSale = useCallback(async (id: string) => {
    if (isSupabaseConfigured && supabase) await supabase.from("sales").delete().eq("id", id);
    globalState = { ...globalState, sales: globalState.sales.filter((s) => s.id !== id) };
    saveLocal(globalState); notify();
  }, []);

  // ─── Goals ───────────────────────────────────────────────────
  const addGoal = useCallback(async (data: Omit<Goal, "id" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString();
    const goal: Goal = { ...data, id: generateId(), createdAt: now, updatedAt: now };
    if (isSupabaseConfigured && supabase) {
      const { data: row } = await supabase.from("goals").insert(toDbGoal(goal)).select().single();
      if (row) goal.id = row.id;
    }
    globalState = { ...globalState, goals: [goal, ...globalState.goals] };
    saveLocal(globalState); notify();
    return goal;
  }, []);

  const updateGoal = useCallback(async (id: string, updates: Partial<Goal>) => {
    const now = new Date().toISOString();
    if (isSupabaseConfigured && supabase)
      await supabase.from("goals").update({ ...toDbGoalPartial(updates), updated_at: now }).eq("id", id);
    globalState = { ...globalState, goals: globalState.goals.map((g) => g.id === id ? { ...g, ...updates, updatedAt: now } : g) };
    saveLocal(globalState); notify();
  }, []);

  const deleteGoal = useCallback(async (id: string) => {
    if (isSupabaseConfigured && supabase) await supabase.from("goals").delete().eq("id", id);
    globalState = { ...globalState, goals: globalState.goals.filter((g) => g.id !== id) };
    saveLocal(globalState); notify();
  }, []);

  // ─── Tasks ───────────────────────────────────────────────────
  const addTask = useCallback(async (data: Omit<Task, "id" | "createdAt" | "updatedAt">) => {
    const now = new Date().toISOString();
    const task: Task = { ...data, id: generateId(), createdAt: now, updatedAt: now };
    if (isSupabaseConfigured && supabase) {
      const { data: row } = await supabase.from("tasks").insert(toDbTask(task)).select().single();
      if (row) task.id = row.id;
    }
    globalState = { ...globalState, tasks: [task, ...globalState.tasks] };
    saveLocal(globalState); notify();
    return task;
  }, []);

  const updateTask = useCallback(async (id: string, updates: Partial<Task>) => {
    const now = new Date().toISOString();
    if (isSupabaseConfigured && supabase)
      await supabase.from("tasks").update({ ...toDbTaskPartial(updates), updated_at: now }).eq("id", id);
    globalState = { ...globalState, tasks: globalState.tasks.map((t) => t.id === id ? { ...t, ...updates, updatedAt: now } : t) };
    saveLocal(globalState); notify();
  }, []);

  const deleteTask = useCallback(async (id: string) => {
    if (isSupabaseConfigured && supabase) await supabase.from("tasks").delete().eq("id", id);
    globalState = { ...globalState, tasks: globalState.tasks.filter((t) => t.id !== id) };
    saveLocal(globalState); notify();
  }, []);

  // ─── Transit ─────────────────────────────────────────────────
  const addTransitOrder = useCallback(async (data: Omit<TransitOrder, "id" | "createdAt">) => {
    const order: TransitOrder = { ...data, id: generateId(), createdAt: new Date().toISOString() };
    if (isSupabaseConfigured && supabase) {
      const { data: row } = await supabase.from("transit_orders").insert(toDbTransit(order)).select().single();
      if (row) order.id = row.id;
    }
    globalState = { ...globalState, transitOrders: [order, ...globalState.transitOrders] };
    saveLocal(globalState); notify();
    return order;
  }, []);

  const updateTransitOrder = useCallback(async (id: string, updates: Partial<TransitOrder>) => {
    if (isSupabaseConfigured && supabase)
      await supabase.from("transit_orders").update(toDbTransitPartial(updates)).eq("id", id);
    globalState = { ...globalState, transitOrders: globalState.transitOrders.map((o) => o.id === id ? { ...o, ...updates } : o) };
    saveLocal(globalState); notify();
  }, []);

  const deleteTransitOrder = useCallback(async (id: string) => {
    if (isSupabaseConfigured && supabase) await supabase.from("transit_orders").delete().eq("id", id);
    globalState = { ...globalState, transitOrders: globalState.transitOrders.filter((o) => o.id !== id) };
    saveLocal(globalState); notify();
  }, []);

  return {
    products: globalState.products, movements: globalState.movements,
    transitOrders: globalState.transitOrders, sales: globalState.sales,
    goals: globalState.goals, tasks: globalState.tasks,
    loading: globalLoading, synced: globalSynced,
    addProduct, updateProduct, deleteProduct,
    addMovement, deleteMovement,
    addSale, deleteSale,
    addGoal, updateGoal, deleteGoal,
    addTask, updateTask, deleteTask,
    addTransitOrder, updateTransitOrder, deleteTransitOrder,
  };
}

// ─── Mappers (DB → App) ──────────────────────────────────────
function mapProduct(row: Record<string, unknown>): Product {
  return {
    id: row.id as string, name: row.name as string, category: (row.category as string) ?? "",
    brand: (row.brand as string) ?? "", flavor: (row.flavor as string) ?? "",
    description: (row.description as string) ?? undefined,
    costPrice: Number(row.cost_price ?? 0), salePrice: Number(row.sale_price ?? 0),
    stock: Number(row.stock ?? 0), minStock: Number(row.min_stock ?? 5),
    supplier: (row.supplier as string) ?? "", supplierLeadTime: Number(row.supplier_lead_time ?? 7),
    imageUrl: (row.image_url as string) ?? undefined,
    createdAt: row.created_at as string, updatedAt: (row.updated_at as string) ?? (row.created_at as string),
  };
}

function mapMovement(row: Record<string, unknown>): InventoryMovement {
  return {
    id: row.id as string, productId: (row.product_id as string) ?? "",
    productName: (row.product_name as string) ?? "", type: row.type as MovementType,
    quantity: Number(row.quantity ?? 0), notes: (row.notes as string) ?? "",
    date: row.date as string, createdAt: row.created_at as string,
  };
}

function mapTransit(row: Record<string, unknown>): TransitOrder {
  return {
    id: row.id as string, productId: (row.product_id as string) ?? null,
    productName: (row.product_name as string) ?? "", supplier: (row.supplier as string) ?? "",
    quantity: Number(row.quantity ?? 0), estimatedArrival: (row.estimated_arrival as string) ?? "",
    status: (row.status as TransitStatus) ?? "en_camino", notes: (row.notes as string) ?? "",
    createdAt: row.created_at as string,
  };
}

function mapSale(row: Record<string, unknown>): Sale {
  return {
    id: row.id as string, productId: (row.product_id as string) ?? "",
    productName: (row.product_name as string) ?? "", quantity: Number(row.quantity ?? 0),
    salePrice: Number(row.sale_price ?? 0), costPrice: Number(row.cost_price ?? 0),
    totalRevenue: Number(row.total_revenue ?? 0), totalCost: Number(row.total_cost ?? 0),
    profit: Number(row.profit ?? 0), paymentMethod: (row.payment_method as PaymentMethod) ?? "efectivo",
    date: row.date as string, createdAt: row.created_at as string,
  };
}

function mapGoal(row: Record<string, unknown>): Goal {
  return {
    id: row.id as string, title: (row.title as string) ?? "", category: (row.category as Goal["category"]) ?? "ventas",
    targetValue: Number(row.target_value ?? 0), currentValue: Number(row.current_value ?? 0),
    unit: (row.unit as string) ?? "", deadline: (row.deadline as string) ?? "",
    priority: (row.priority as Goal["priority"]) ?? "media", status: (row.status as GoalStatus) ?? "pendiente",
    autoTrack: Boolean(row.auto_track ?? false), notes: (row.notes as string) ?? "",
    createdAt: row.created_at as string, updatedAt: (row.updated_at as string) ?? (row.created_at as string),
  };
}

function mapTask(row: Record<string, unknown>): Task {
  return {
    id: row.id as string, title: (row.title as string) ?? "", description: (row.description as string) ?? "",
    priority: (row.priority as Task["priority"]) ?? "normal", category: (row.category as Task["category"]) ?? "operaciones",
    date: (row.date as string) ?? getCurrentDate(), time: (row.time as string) ?? "",
    estimatedMinutes: Number(row.estimated_minutes ?? 30), status: (row.status as TaskStatus) ?? "pendiente",
    origin: (row.origin as Task["origin"]) ?? "manual", sourceAlertId: (row.source_alert_id as string) ?? "",
    sourceAlertType: (row.source_alert_type as string) ?? "", calendarEventId: (row.calendar_event_id as string) ?? "",
    calendarSynced: Boolean(row.calendar_synced ?? false), notes: (row.notes as string) ?? "",
    createdAt: row.created_at as string, updatedAt: (row.updated_at as string) ?? (row.created_at as string),
  };
}

// ─── Serializers (App → DB) ──────────────────────────────────
function toDbProduct(p: Product) {
  return {
    id: p.id, name: p.name, category: p.category, brand: p.brand, flavor: p.flavor,
    description: p.description ?? null,
    cost_price: p.costPrice, sale_price: p.salePrice, stock: p.stock, min_stock: p.minStock,
    supplier: p.supplier, supplier_lead_time: p.supplierLeadTime,
    image_url: p.imageUrl ?? null,
    created_at: p.createdAt, updated_at: p.updatedAt,
  };
}

function toDbProductPartial(p: Partial<Product>) {
  const o: Record<string, unknown> = {};
  if (p.name !== undefined) o.name = p.name;
  if (p.category !== undefined) o.category = p.category;
  if (p.brand !== undefined) o.brand = p.brand;
  if (p.flavor !== undefined) o.flavor = p.flavor;
  if (p.description !== undefined) o.description = p.description ?? null;
  if (p.costPrice !== undefined) o.cost_price = p.costPrice;
  if (p.salePrice !== undefined) o.sale_price = p.salePrice;
  if (p.stock !== undefined) o.stock = p.stock;
  if (p.minStock !== undefined) o.min_stock = p.minStock;
  if (p.supplier !== undefined) o.supplier = p.supplier;
  if (p.supplierLeadTime !== undefined) o.supplier_lead_time = p.supplierLeadTime;
  if (p.imageUrl !== undefined) o.image_url = p.imageUrl ?? null;
  return o;
}

function toDbMovement(m: InventoryMovement) {
  return {
    id: m.id, product_id: m.productId || null, product_name: m.productName,
    type: m.type, quantity: m.quantity, notes: m.notes, date: m.date, created_at: m.createdAt,
  };
}

function toDbSale(s: Sale) {
  return {
    id: s.id, product_id: s.productId || null, product_name: s.productName,
    quantity: s.quantity, sale_price: s.salePrice, cost_price: s.costPrice,
    total_revenue: s.totalRevenue, total_cost: s.totalCost, profit: s.profit,
    payment_method: s.paymentMethod, date: s.date, created_at: s.createdAt,
  };
}

function toDbGoal(g: Goal) {
  return {
    id: g.id, title: g.title, category: g.category, target_value: g.targetValue,
    current_value: g.currentValue, unit: g.unit, deadline: g.deadline || null,
    priority: g.priority, status: g.status, auto_track: g.autoTrack, notes: g.notes,
    created_at: g.createdAt, updated_at: g.updatedAt,
  };
}

function toDbGoalPartial(g: Partial<Goal>) {
  const o: Record<string, unknown> = {};
  if (g.title !== undefined) o.title = g.title;
  if (g.category !== undefined) o.category = g.category;
  if (g.targetValue !== undefined) o.target_value = g.targetValue;
  if (g.currentValue !== undefined) o.current_value = g.currentValue;
  if (g.unit !== undefined) o.unit = g.unit;
  if (g.deadline !== undefined) o.deadline = g.deadline || null;
  if (g.priority !== undefined) o.priority = g.priority;
  if (g.status !== undefined) o.status = g.status;
  if (g.autoTrack !== undefined) o.auto_track = g.autoTrack;
  if (g.notes !== undefined) o.notes = g.notes;
  return o;
}

function toDbTask(t: Task) {
  return {
    id: t.id, title: t.title, description: t.description, priority: t.priority,
    category: t.category, date: t.date, time: t.time || null, estimated_minutes: t.estimatedMinutes,
    status: t.status, origin: t.origin, source_alert_id: t.sourceAlertId || null,
    source_alert_type: t.sourceAlertType || null, calendar_event_id: t.calendarEventId || null,
    calendar_synced: t.calendarSynced, notes: t.notes, created_at: t.createdAt, updated_at: t.updatedAt,
  };
}

function toDbTaskPartial(t: Partial<Task>) {
  const o: Record<string, unknown> = {};
  if (t.title !== undefined) o.title = t.title;
  if (t.description !== undefined) o.description = t.description;
  if (t.priority !== undefined) o.priority = t.priority;
  if (t.category !== undefined) o.category = t.category;
  if (t.date !== undefined) o.date = t.date;
  if (t.time !== undefined) o.time = t.time || null;
  if (t.estimatedMinutes !== undefined) o.estimated_minutes = t.estimatedMinutes;
  if (t.status !== undefined) o.status = t.status;
  if (t.notes !== undefined) o.notes = t.notes;
  if (t.calendarEventId !== undefined) o.calendar_event_id = t.calendarEventId || null;
  if (t.calendarSynced !== undefined) o.calendar_synced = t.calendarSynced;
  return o;
}

function toDbTransit(o: TransitOrder) {
  return {
    id: o.id, product_id: o.productId || null, product_name: o.productName,
    supplier: o.supplier, quantity: o.quantity, estimated_arrival: o.estimatedArrival || null,
    status: o.status, notes: o.notes, created_at: o.createdAt,
  };
}

function toDbTransitPartial(o: Partial<TransitOrder>) {
  const out: Record<string, unknown> = {};
  if (o.productId !== undefined) out.product_id = o.productId || null;
  if (o.productName !== undefined) out.product_name = o.productName;
  if (o.supplier !== undefined) out.supplier = o.supplier;
  if (o.quantity !== undefined) out.quantity = o.quantity;
  if (o.estimatedArrival !== undefined) out.estimated_arrival = o.estimatedArrival || null;
  if (o.status !== undefined) out.status = o.status;
  if (o.notes !== undefined) out.notes = o.notes;
  return out;
}
