import { useState, useRef } from "react";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { addClient } from "@/lib/clientStore";
import { addExpense } from "@/lib/expenseStore";
import type { PaymentMethod } from "@/lib/types";
import {
  Sparkles, ChevronRight, Check, Loader2, BarChart2,
  Package, ShoppingCart, Target, Users, Zap, ArrowRight,
} from "lucide-react";

interface Props { onComplete: () => void; }

// ── Demo data definitions ─────────────────────────────────────

const DEMO_PRODUCTS = [
  { name: "Creatina Grizzly 300g", category: "Creatina", brand: "Grizzly Bear", flavor: "Neutro", description: "Monohidrato de creatina pura Creapure®. 60 servicios de 5g.", costPrice: 11500, salePrice: 19500, stock: 25, minStock: 8, supplier: "SupFit Distribución", supplierLeadTime: 7, imageUrl: "https://placehold.co/400x400/1c1410/D4913A?text=🐻%0ACreatina%0AGrizzly" },
  { name: "Creatina Inner Armour 300g", category: "Creatina", brand: "Inner Armour", flavor: "Neutro", description: "Creatina monohidrato micronizada. Alta pureza y solubilidad.", costPrice: 9800, salePrice: 16500, stock: 18, minStock: 6, supplier: "SupFit Distribución", supplierLeadTime: 7, imageUrl: "https://placehold.co/400x400/0e1c14/4ade80?text=Inner%0AArmour%0ACreatina" },
  { name: "Proteína Whey Gold 5lb", category: "Proteína", brand: "Optimum Nutrition", flavor: "Chocolate", description: "Proteína de suero de leche. 24g proteína por servicio. 74 servicios.", costPrice: 38000, salePrice: 65000, stock: 22, minStock: 5, supplier: "NutriImport SA", supplierLeadTime: 14, imageUrl: "https://placehold.co/400x400/1a0e0e/ef4444?text=Proteína%0AWhey%0AGold+5lb" },
  { name: "Pre-Workout C4 Original 390g", category: "Pre-Workout", brand: "Cellucor", flavor: "Fruit Punch", description: "Pre-entreno con beta-alanina, arginina y cafeína. 30 servicios.", costPrice: 21000, salePrice: 36000, stock: 12, minStock: 5, supplier: "NutriImport SA", supplierLeadTime: 14, imageUrl: "https://placehold.co/400x400/1a0a0e/f97316?text=C4+Pre%0AWorkout%0AOriginal" },
  { name: "BCAA 2:1:1 Power Series 500g", category: "BCAA", brand: "Muscletech", flavor: "Sandía", description: "Aminoácidos ramificados 2:1:1. Recuperación muscular óptima.", costPrice: 17000, salePrice: 28500, stock: 16, minStock: 6, supplier: "SupFit Distribución", supplierLeadTime: 7, imageUrl: "https://placehold.co/400x400/0e0e1c/818cf8?text=BCAA%0A2:1:1%0APower" },
  { name: "Multivitamínico Sport Complex x90", category: "Vitaminas", brand: "Optimum Nutrition", flavor: "N/A", description: "Complejo multivitamínico deportivo. 23 vitaminas y minerales.", costPrice: 7800, salePrice: 13500, stock: 24, minStock: 8, supplier: "VitalSupp", supplierLeadTime: 7, imageUrl: "https://placehold.co/400x400/0e1a0e/22c55e?text=Multi%0AVitamínico%0ASport" },
];

function dAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().split("T")[0];
}

type SalePlan = { pIdx: number; qty: number; ago: number; pay: PaymentMethod };
const DEMO_SALES: SalePlan[] = [
  // Proteína (12 sales)
  { pIdx: 0, qty: 1, ago: 58, pay: "efectivo" },
  { pIdx: 0, qty: 1, ago: 52, pay: "mercadopago" },
  { pIdx: 0, qty: 1, ago: 47, pay: "transferencia" },
  { pIdx: 0, qty: 1, ago: 43, pay: "efectivo" },
  { pIdx: 0, qty: 1, ago: 39, pay: "mercadopago" },
  { pIdx: 0, qty: 1, ago: 35, pay: "efectivo" },
  { pIdx: 0, qty: 1, ago: 30, pay: "debito" },
  { pIdx: 0, qty: 1, ago: 25, pay: "mercadopago" },
  { pIdx: 0, qty: 1, ago: 20, pay: "transferencia" },
  { pIdx: 0, qty: 1, ago: 13, pay: "efectivo" },
  { pIdx: 0, qty: 1, ago: 9,  pay: "mercadopago" },
  { pIdx: 0, qty: 1, ago: 3,  pay: "efectivo" },
  // Creatina (8 sales, including 2-unit)
  { pIdx: 1, qty: 1, ago: 57, pay: "efectivo" },
  { pIdx: 1, qty: 2, ago: 50, pay: "mercadopago" },
  { pIdx: 1, qty: 1, ago: 44, pay: "efectivo" },
  { pIdx: 1, qty: 1, ago: 38, pay: "transferencia" },
  { pIdx: 1, qty: 1, ago: 29, pay: "efectivo" },
  { pIdx: 1, qty: 1, ago: 22, pay: "mercadopago" },
  { pIdx: 1, qty: 2, ago: 14, pay: "efectivo" },
  { pIdx: 1, qty: 1, ago: 5,  pay: "efectivo" },
  // Pre-Workout (6 sales)
  { pIdx: 2, qty: 1, ago: 55, pay: "mercadopago" },
  { pIdx: 2, qty: 1, ago: 46, pay: "efectivo" },
  { pIdx: 2, qty: 1, ago: 37, pay: "transferencia" },
  { pIdx: 2, qty: 2, ago: 27, pay: "efectivo" },
  { pIdx: 2, qty: 1, ago: 15, pay: "mercadopago" },
  { pIdx: 2, qty: 1, ago: 7,  pay: "efectivo" },
  // BCAA (7 sales)
  { pIdx: 3, qty: 1, ago: 56, pay: "efectivo" },
  { pIdx: 3, qty: 1, ago: 48, pay: "transferencia" },
  { pIdx: 3, qty: 2, ago: 40, pay: "mercadopago" },
  { pIdx: 3, qty: 1, ago: 32, pay: "efectivo" },
  { pIdx: 3, qty: 1, ago: 23, pay: "efectivo" },
  { pIdx: 3, qty: 2, ago: 11, pay: "debito" },
  { pIdx: 3, qty: 1, ago: 4,  pay: "mercadopago" },
  // L-Carnitina (4 sales)
  { pIdx: 4, qty: 1, ago: 53, pay: "efectivo" },
  { pIdx: 4, qty: 1, ago: 43, pay: "mercadopago" },
  { pIdx: 4, qty: 1, ago: 26, pay: "efectivo" },
  { pIdx: 4, qty: 1, ago: 10, pay: "transferencia" },
  // Multi (4 sales)
  { pIdx: 5, qty: 1, ago: 51, pay: "efectivo" },
  { pIdx: 5, qty: 1, ago: 41, pay: "mercadopago" },
  { pIdx: 5, qty: 1, ago: 19, pay: "efectivo" },
  { pIdx: 5, qty: 1, ago: 6,  pay: "efectivo" },
];

function today(): string { return new Date().toISOString().split("T")[0]; }
function fromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

// ── Component ─────────────────────────────────────────────────

type Step = "welcome" | "business" | "choice" | "loading" | "done";

export default function Onboarding({ onComplete }: Props) {
  const { addProduct, addSale, addGoal, addTask } = useStore();

  const [step, setStep] = useState<Step>("welcome");
  const [bizName, setBizName] = useState("Makako Suplementos");
  const [monthlyGoal, setMonthlyGoal] = useState("800000");
  const [progress, setProgress] = useState({ step: 0, total: 5, label: "Preparando..." });
  const [seedStats, setSeedStats] = useState({ products: 0, sales: 0, goals: 0, tasks: 0 });

  async function runDemoSeed() {
    setStep("loading");
    try {
      // 1. Products
      setProgress({ step: 1, total: 5, label: "Cargando productos..." });
      const prods = [];
      for (const p of DEMO_PRODUCTS) {
        const product = await addProduct(p);
        prods.push(product);
      }
      setSeedStats((s) => ({ ...s, products: prods.length }));

      // 2. Sales (sequential to respect stock validation)
      setProgress({ step: 2, total: 5, label: "Registrando ventas históricas..." });
      let salesCount = 0;
      for (const plan of DEMO_SALES) {
        const product = prods[plan.pIdx];
        if (!product) continue;
        const result = await addSale({
          productId: product.id,
          quantity: plan.qty,
          salePrice: product.salePrice,
          paymentMethod: plan.pay,
          date: dAgo(plan.ago),
        });
        if (result.success) salesCount++;
      }
      setSeedStats((s) => ({ ...s, sales: salesCount }));

      // 3. Goals
      setProgress({ step: 3, total: 5, label: "Configurando metas..." });
      const deadline = fromNow(15);
      await addGoal({ title: "Meta de ventas mayo", category: "ventas", targetValue: parseInt(monthlyGoal), currentValue: 0, unit: "$", deadline, priority: "alta", status: "en_progreso", autoTrack: true, notes: "" });
      await addGoal({ title: "20 publicaciones en Instagram", category: "contenido", targetValue: 20, currentValue: 11, unit: "posts", deadline, priority: "media", status: "en_progreso", autoTrack: false, notes: "Incluir reels y stories de productos" });
      await addGoal({ title: "Reponer stock 3 productos", category: "inventario", targetValue: 3, currentValue: 1, unit: "pedidos", deadline: fromNow(7), priority: "alta", status: "en_progreso", autoTrack: false, notes: "" });
      await addGoal({ title: "Registrar 15 clientes", category: "ventas", targetValue: 15, currentValue: 5, unit: "clientes", deadline: fromNow(14), priority: "media", status: "en_progreso", autoTrack: false, notes: "" });
      setSeedStats((s) => ({ ...s, goals: 4 }));

      // 4. Tasks
      setProgress({ step: 4, total: 5, label: "Creando agenda operativa..." });
      const taskBase = { origin: "manual" as const, sourceAlertId: "", sourceAlertType: "", calendarEventId: "", calendarSynced: false, time: "", notes: "", estimatedMinutes: 30 };
      await addTask({ title: "Publicar reel de Creatina Creapure", description: "Demostración de resultados", priority: "importante", category: "contenido", date: today(), status: "pendiente", ...taskBase });
      await addTask({ title: "Reponer stock Pre-Workout C4", description: "Hacer pedido a NutriImport SA — stock bajo", priority: "urgente", category: "inventario", date: today(), status: "pendiente", ...taskBase });
      await addTask({ title: "Llamar a distribuidora para precio Proteína", description: "Consultar precio mayorista para junio", priority: "urgente", category: "proveedores", date: today(), status: "pendiente", ...taskBase });
      await addTask({ title: "Controlar stock L-Carnitina", description: "Verificar stock físico vs sistema", priority: "critica", category: "inventario", date: today(), status: "pendiente", ...taskBase });
      await addTask({ title: "Diseñar historias nuevos productos", description: "3 historias para stories de Instagram", priority: "normal", category: "marketing", date: fromNow(1), status: "pendiente", ...taskBase });
      await addTask({ title: "Revisar métricas semanales", description: "KPIs de ventas y contenido", priority: "importante", category: "operaciones", date: fromNow(1), status: "pendiente", ...taskBase });
      await addTask({ title: "Confirmar envío pedido BCAA", description: "SupFit confirmación de fecha", priority: "normal", category: "proveedores", date: fromNow(2), status: "pendiente", ...taskBase });
      await addTask({ title: "Armar planilla de costos mayo", description: "Incluir gastos operativos del mes", priority: "importante", category: "operaciones", date: fromNow(2), status: "pendiente", ...taskBase });
      setSeedStats((s) => ({ ...s, tasks: 8 }));

      // 5. Clients & Expenses (localStorage)
      setProgress({ step: 5, total: 5, label: "Cargando clientes y gastos..." });
      const contactDate = dAgo(45);
      addClient({ name: "María González", phone: "+54 11 4523-7890", instagram: "@mariagonzalez_fit", isVip: true, tags: ["vip", "frecuente"], notes: "Compra Proteína Whey Gold todos los meses. Fan de ON.", totalSpent: 195000, purchaseCount: 3, firstContactDate: contactDate, lastPurchaseDate: dAgo(13) });
      addClient({ name: "Lucas Rodríguez", phone: "+54 11 3871-2234", instagram: "@lucas.fitness", isVip: false, tags: ["frecuente"], notes: "Cliente regular de Creatina y BCAA.", totalSpent: 117000, purchaseCount: 6, firstContactDate: dAgo(50), lastPurchaseDate: dAgo(5) });
      addClient({ name: "Sofía Martínez", phone: "+54 11 5612-9901", instagram: "", isVip: false, tags: ["mayorista", "nuevo"], notes: "Compra al por mayor para su gym. Interesada en Proteína x caja.", totalSpent: 260000, purchaseCount: 2, firstContactDate: dAgo(20), lastPurchaseDate: dAgo(14) });
      addClient({ name: "Valentina Torres", phone: "+54 11 7823-4456", instagram: "@valen_healthy", isVip: true, tags: ["vip", "influencer", "frecuente"], notes: "Influencer fitness. Canjea productos por contenido. 15K seguidores.", totalSpent: 142000, purchaseCount: 5, firstContactDate: dAgo(60), lastPurchaseDate: dAgo(4) });
      addClient({ name: "Diego Fernández", phone: "+54 11 2934-5678", instagram: "@dieguito_gym", isVip: false, tags: ["frecuente"], notes: "Entrena en BoxFit. Compra Pre-Workout y BCAA regularmente.", totalSpent: 94000, purchaseCount: 4, firstContactDate: dAgo(35), lastPurchaseDate: dAgo(11) });

      addExpense({ description: "Alquiler depósito mayo", amount: 45000, category: "alquiler", date: dAgo(15), recurring: true, notes: "Depósito en Palermo - $45.000/mes" });
      addExpense({ description: "Meta Ads — campaña mayo", amount: 25000, category: "marketing", date: dAgo(11), recurring: false, notes: "Campaña Proteína + Creatina — mayo" });
      addExpense({ description: "Logística distribución zona norte", amount: 12000, category: "logistica", date: dAgo(6), recurring: false, notes: "Envíos semana del 10/5" });

      setProgress({ step: 5, total: 5, label: "¡Datos cargados!" });
      setStep("done");
    } catch (err) {
      console.error("Seed error:", err);
      setStep("done");
    }
  }

  function startWithEmpty() {
    addGoal({ title: `Meta de ventas — ${new Date().toLocaleString("es-AR", { month: "long" })}`, category: "ventas", targetValue: parseInt(monthlyGoal) || 500000, currentValue: 0, unit: "$", deadline: fromNow(15), priority: "alta", status: "en_progreso", autoTrack: true, notes: "" });
    setStep("done");
  }

  function complete() {
    localStorage.setItem("makako-onboarding-v1", "done");
    localStorage.setItem("makako-business-name", bizName);
    onComplete();
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col items-center justify-center px-5 py-8">
      <div className="w-full max-w-sm">
        {/* Step dots */}
        {step !== "loading" && step !== "done" && (
          <div className="flex items-center justify-center gap-2 mb-8">
            {(["welcome", "business", "choice"] as Step[]).map((s, i) => (
              <div key={s} className={cn("h-1.5 rounded-full transition-all",
                s === step ? "w-8 bg-primary" : ["welcome", "business", "choice"].indexOf(s) < ["welcome", "business", "choice"].indexOf(step) ? "w-4 bg-primary/60" : "w-4 bg-border"
              )} />
            ))}
          </div>
        )}

        {/* ── Welcome ─────────────────────────────────────────── */}
        {step === "welcome" && (
          <div className="space-y-8 text-center">
            <div>
              <div className="w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-6">
                <Sparkles size={36} className="text-primary" />
              </div>
              <h1 className="text-2xl font-black tracking-tight">Makako OS</h1>
              <p className="text-sm text-muted-foreground mt-2">Tu sistema operativo para el negocio de suplementos</p>
            </div>
            <div className="space-y-2 text-left">
              {[
                { icon: <BarChart2 size={14} className="text-primary" />, text: "Dashboard financiero en tiempo real" },
                { icon: <Package size={14} className="text-emerald-400" />, text: "Control de inventario y stock" },
                { icon: <ShoppingCart size={14} className="text-blue-400" />, text: "Registro de ventas en segundos" },
                { icon: <Target size={14} className="text-amber-400" />, text: "Metas y KPIs operativos" },
                { icon: <Users size={14} className="text-purple-400" />, text: "CRM de clientes VIP" },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                  {item.icon}
                  <span className="text-sm">{item.text}</span>
                </div>
              ))}
            </div>
            <button onClick={() => setStep("business")}
              className="w-full py-4 bg-primary text-primary-foreground rounded-2xl text-base font-bold hover:bg-primary/90 active:scale-[0.98] transition-all flex items-center justify-center gap-2">
              Comenzar <ArrowRight size={18} />
            </button>
          </div>
        )}

        {/* ── Business config ──────────────────────────────────── */}
        {step === "business" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Tu negocio</h2>
              <p className="text-sm text-muted-foreground mt-1">Configurá los datos básicos de tu operación</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 block">Nombre del negocio</label>
                <input
                  type="text"
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  placeholder="Ej: Makako Suplementos"
                  className="w-full bg-card border border-border rounded-xl px-4 py-3.5 text-sm focus:border-primary/40 outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 block">Meta mensual de ventas ($)</label>
                <input
                  type="number"
                  value={monthlyGoal}
                  onChange={(e) => setMonthlyGoal(e.target.value)}
                  placeholder="Ej: 500000"
                  className="w-full bg-card border border-border rounded-xl px-4 py-3.5 text-sm focus:border-primary/40 outline-none"
                />
                {monthlyGoal && <p className="text-xs text-muted-foreground mt-1.5 ml-1">${parseInt(monthlyGoal || "0").toLocaleString("es-AR")} / mes</p>}
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setStep("welcome")} className="px-5 py-3.5 bg-secondary border border-border rounded-xl text-sm font-semibold text-muted-foreground">
                Atrás
              </button>
              <button onClick={() => setStep("choice")} disabled={!bizName}
                className="flex-1 py-3.5 bg-primary text-primary-foreground rounded-xl text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                Siguiente <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* ── Demo choice ──────────────────────────────────────── */}
        {step === "choice" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold tracking-tight">¿Con qué datos empezás?</h2>
              <p className="text-sm text-muted-foreground mt-1">Podés cargar datos demo para ver la app funcionando al 100%</p>
            </div>

            <button onClick={runDemoSeed}
              className="w-full bg-primary/8 border-2 border-primary/30 rounded-2xl p-5 text-left hover:border-primary/50 active:scale-[0.98] transition-all">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                  <Sparkles size={18} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-bold">Datos demo de suplementos</p>
                  <p className="text-xs text-primary font-semibold">Recomendado</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  "6 productos reales",
                  "40+ ventas (60 días)",
                  "4 metas configuradas",
                  "5 clientes con historial",
                  "8 tareas operativas",
                  "P&L completo",
                ].map((item) => (
                  <div key={item} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Check size={10} className="text-primary flex-shrink-0" /> {item}
                  </div>
                ))}
              </div>
            </button>

            <button onClick={startWithEmpty}
              className="w-full bg-card border border-border rounded-2xl p-5 text-left hover:border-border/80 active:scale-[0.98] transition-all">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center">
                  <Zap size={18} className="text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-bold">Empezar con mis datos</p>
                  <p className="text-xs text-muted-foreground">App limpia, lista para tu negocio real</p>
                </div>
              </div>
            </button>

            <button onClick={() => setStep("business")} className="text-xs text-muted-foreground text-center w-full">← Volver</button>
          </div>
        )}

        {/* ── Loading ──────────────────────────────────────────── */}
        {step === "loading" && (
          <div className="space-y-8 text-center">
            <div>
              <div className="w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
                <Loader2 size={32} className="text-primary animate-spin" />
              </div>
              <h2 className="text-lg font-bold">Cargando datos demo</h2>
              <p className="text-sm text-muted-foreground mt-1">{progress.label}</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Progreso</span>
                <span>{progress.step}/{progress.total}</span>
              </div>
              <div className="h-2 bg-secondary rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: `${(progress.step / progress.total) * 100}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Productos", value: seedStats.products, icon: "📦" },
                { label: "Ventas", value: seedStats.sales, icon: "💰" },
                { label: "Metas", value: seedStats.goals, icon: "🎯" },
                { label: "Tareas", value: seedStats.tasks, icon: "✅" },
              ].map((s) => (
                <div key={s.label} className="bg-card border border-border rounded-xl px-3 py-2.5 text-center">
                  <p className="text-xl font-bold">{s.value > 0 ? s.value : <span className="text-muted-foreground/30">—</span>}</p>
                  <p className="text-[10px] text-muted-foreground">{s.icon} {s.label}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Done ─────────────────────────────────────────────── */}
        {step === "done" && (
          <div className="space-y-8 text-center">
            <div>
              <div className="w-20 h-20 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
                <Check size={36} className="text-emerald-400" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">¡{bizName} está listo!</h2>
              <p className="text-sm text-muted-foreground mt-2">Tu sistema operativo está configurado y listo para usar</p>
            </div>

            {seedStats.sales > 0 && (
              <div className="bg-card border border-border rounded-2xl p-4 text-left space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Datos cargados</p>
                {[
                  { icon: "📦", label: "Productos", value: seedStats.products },
                  { icon: "💰", label: "Ventas registradas", value: seedStats.sales },
                  { icon: "🎯", label: "Metas configuradas", value: seedStats.goals },
                  { icon: "✅", label: "Tareas en agenda", value: seedStats.tasks },
                  { icon: "👥", label: "Clientes en CRM", value: 5 },
                  { icon: "💸", label: "Gastos del mes", value: 3 },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2">
                    <span className="text-sm">{item.icon}</span>
                    <span className="text-xs text-muted-foreground flex-1">{item.label}</span>
                    <span className="text-xs font-bold text-emerald-400">{item.value} ✓</span>
                  </div>
                ))}
              </div>
            )}

            <button onClick={complete}
              className="w-full py-4 bg-primary text-primary-foreground rounded-2xl text-base font-bold hover:bg-primary/90 active:scale-[0.98] transition-all flex items-center justify-center gap-2">
              Ir al dashboard <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
