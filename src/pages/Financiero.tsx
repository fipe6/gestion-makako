import { useState, useMemo, useEffect } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  getMonthlyPnL, getProductMargins, getCurrentMonthPnL,
  getMonthGrowth, getQuarterlyProjection, fmt,
} from "@/lib/financiero";
import {
  getExpenses, addExpense, deleteExpense,
  EXPENSE_CATEGORY_LABELS, EXPENSE_CATEGORY_ICONS,
  type Expense, type ExpenseCategory,
} from "@/lib/expenseStore";
import { exportBackup, exportCSV } from "@/lib/backup";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid, ReferenceLine,
} from "recharts";
import {
  DollarSign, TrendingUp, TrendingDown, ShoppingBag,
  Plus, Trash2, Download, Package, ChevronDown, ChevronUp,
  AlertCircle, ArrowUpRight, ArrowDownRight, Target,
} from "lucide-react";

type Tab = "resumen" | "gastos" | "margenes";

export default function Financiero() {
  usePageTracking("financiero", "Financiero");
  const { products, sales, goals, tasks, movements } = useStore();
  const [tab, setTab] = useState<Tab>("resumen");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showAddExpense, setShowAddExpense] = useState(false);

  useEffect(() => { setExpenses(getExpenses()); }, []);

  const pnl6 = useMemo(() => getMonthlyPnL(sales, expenses, 6), [sales, expenses]);
  const currentPnL = useMemo(() => getCurrentMonthPnL(sales, expenses), [sales, expenses]);
  const growth = useMemo(() => getMonthGrowth(pnl6), [pnl6]);
  const projection = useMemo(() => getQuarterlyProjection(pnl6), [pnl6]);
  const margins = useMemo(() => getProductMargins(products, sales), [products, sales]);
  const monthExpenses = useMemo(() => getExpenses().filter((e) => e.date?.startsWith(currentPnL.month)), [expenses, currentPnL]);

  function handleAddExpense(data: Omit<Expense, "id" | "createdAt">) {
    addExpense(data);
    setExpenses(getExpenses());
    setShowAddExpense(false);
  }

  function handleDeleteExpense(id: string) {
    deleteExpense(id);
    setExpenses(getExpenses());
  }

  const TABS: { id: Tab; label: string }[] = [
    { id: "resumen",  label: "Resumen P&L" },
    { id: "gastos",   label: "Gastos" },
    { id: "margenes", label: "Márgenes" },
  ];

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Centro Financiero</h1>
            <p className="text-xs text-muted-foreground mt-0.5">P&amp;L · Márgenes · Gastos operativos</p>
          </div>
          <button
            onClick={() => exportCSV(sales)}
            className="flex items-center gap-1.5 px-3 py-2 bg-secondary border border-border rounded-xl text-xs text-muted-foreground hover:border-primary/30 transition-all"
          >
            <Download size={12} /> CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 px-4 mb-4">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn("flex-1 py-2 rounded-xl text-xs font-semibold transition-all border",
              tab === t.id ? "bg-primary text-primary-foreground border-primary" : "bg-secondary border-border text-muted-foreground")}
          >{t.label}</button>
        ))}
      </div>

      {tab === "resumen" && (
        <ResumenTab pnl6={pnl6} currentPnL={currentPnL} growth={growth} projection={projection} />
      )}
      {tab === "gastos" && (
        <GastosTab
          expenses={expenses}
          monthExpenses={monthExpenses}
          onAdd={() => setShowAddExpense(true)}
          onDelete={handleDeleteExpense}
        />
      )}
      {tab === "margenes" && (
        <MargenesTab margins={margins} />
      )}

      {showAddExpense && (
        <ExpenseModal onSave={handleAddExpense} onClose={() => setShowAddExpense(false)} />
      )}
    </div>
  );
}

// ── Resumen Tab ───────────────────────────────────────────────

function ResumenTab({ pnl6, currentPnL, growth, projection }: {
  pnl6: ReturnType<typeof getMonthlyPnL>;
  currentPnL: ReturnType<typeof getCurrentMonthPnL>;
  growth: { revenue: number; profit: number };
  projection: number;
}) {
  const chartData = pnl6.map((m) => ({
    name: m.monthLabel.split(" ")[0],
    Revenue: Math.round(m.revenue),
    "Ganancia Neta": Math.round(m.netProfit),
    Gastos: Math.round(m.operatingExpenses),
  }));

  return (
    <div className="px-4 space-y-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2">
        <PnLCard
          label="Ingresos del mes"
          value={fmt(currentPnL.revenue)}
          sub={`${growth.revenue >= 0 ? "+" : ""}${growth.revenue.toFixed(0)}% vs. mes ant.`}
          color={currentPnL.revenue > 0 ? "text-emerald-400" : "text-muted-foreground"}
          up={growth.revenue >= 0}
        />
        <PnLCard
          label="Ganancia bruta"
          value={fmt(currentPnL.grossProfit)}
          sub={`Margen ${currentPnL.grossMargin.toFixed(1)}%`}
          color={currentPnL.grossProfit >= 0 ? "text-emerald-400" : "text-red-400"}
        />
        <PnLCard
          label="Gastos operativos"
          value={fmt(currentPnL.operatingExpenses)}
          sub="Alquiler, servicios, etc."
          color="text-amber-400"
        />
        <PnLCard
          label="Utilidad neta"
          value={fmt(currentPnL.netProfit)}
          sub={`Margen ${currentPnL.netMargin.toFixed(1)}%`}
          color={currentPnL.netProfit >= 0 ? "text-emerald-400" : "text-red-400"}
          up={currentPnL.netProfit >= 0}
        />
      </div>

      {/* Proyección trimestral */}
      <div className="bg-primary/8 border border-primary/20 rounded-2xl px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-xs text-primary font-semibold uppercase tracking-wide">Proyección trimestral</p>
          <p className="text-2xl font-bold mt-0.5">{fmt(projection)}</p>
          <p className="text-[10px] text-muted-foreground">Basado en promedio últimos 3 meses</p>
        </div>
        <Target size={28} className="text-primary/40" />
      </div>

      {/* Gráfico 6 meses */}
      <div className="bg-card border border-border rounded-2xl p-4">
        <p className="text-xs font-semibold text-muted-foreground mb-3">Evolución 6 meses</p>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={chartData} barGap={2}>
            <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#6b7280" }} axisLine={false} tickLine={false} />
            <YAxis hide />
            <Tooltip
              contentStyle={{ background: "#1a1a1a", border: "1px solid #2d2d2d", borderRadius: 10, fontSize: 11 }}
              formatter={(v: number) => fmt(v)}
            />
            <Bar dataKey="Revenue" fill="#10b981" radius={[3, 3, 0, 0]} />
            <Bar dataKey="Ganancia Neta" fill="#3b82f6" radius={[3, 3, 0, 0]} />
            <Bar dataKey="Gastos" fill="#f59e0b" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <div className="flex items-center gap-4 mt-2 justify-center">
          <Legend color="bg-emerald-500" label="Ingresos" />
          <Legend color="bg-blue-500" label="Ganancia neta" />
          <Legend color="bg-amber-500" label="Gastos op." />
        </div>
      </div>

      {/* COGS breakdown */}
      <div className="bg-card border border-border rounded-2xl px-4 py-3">
        <p className="text-xs font-semibold text-muted-foreground mb-3">Estructura del mes</p>
        <div className="space-y-2.5">
          {[
            { label: "Ingresos brutos", value: currentPnL.revenue, color: "bg-emerald-400" },
            { label: "Costo de productos (CMV)", value: -currentPnL.cogs, color: "bg-slate-600" },
            { label: "Ganancia bruta", value: currentPnL.grossProfit, color: "bg-blue-400" },
            { label: "Gastos operativos", value: -currentPnL.operatingExpenses, color: "bg-amber-400" },
            { label: "Utilidad neta", value: currentPnL.netProfit, color: currentPnL.netProfit >= 0 ? "bg-emerald-500" : "bg-red-500" },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-3">
              <div className={cn("w-2 h-2 rounded-full flex-shrink-0", row.color)} />
              <span className="text-xs text-muted-foreground flex-1">{row.label}</span>
              <span className={cn("text-xs font-bold", row.value >= 0 ? "text-foreground" : "text-red-400")}>
                {row.value < 0 ? `-${fmt(Math.abs(row.value))}` : fmt(row.value)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Gastos Tab ────────────────────────────────────────────────

function GastosTab({ expenses, monthExpenses, onAdd, onDelete }: {
  expenses: Expense[];
  monthExpenses: Expense[];
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  const totalMonth = monthExpenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="px-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Total este mes</p>
          <p className="text-2xl font-bold text-amber-400">{fmt(totalMonth)}</p>
        </div>
        <button onClick={onAdd}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:bg-primary/90 transition-all">
          <Plus size={13} /> Agregar gasto
        </button>
      </div>

      {expenses.length === 0 ? (
        <EmptyState icon="💸" title="Sin gastos registrados" sub="Registrá tus gastos operativos para ver la utilidad neta real." />
      ) : (
        <div className="space-y-2">
          {expenses.map((exp) => (
            <div key={exp.id} className="flex items-center gap-3 bg-card border border-border rounded-xl px-3 py-3">
              <span className="text-xl flex-shrink-0">{EXPENSE_CATEGORY_ICONS[exp.category] ?? "📎"}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate">{exp.description}</p>
                <p className="text-[10px] text-muted-foreground">{EXPENSE_CATEGORY_LABELS[exp.category]} · {exp.date}</p>
                {exp.recurring && <span className="text-[9px] text-blue-400">🔄 Recurrente</span>}
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-bold text-amber-400">{fmt(exp.amount)}</p>
              </div>
              <button onClick={() => onDelete(exp.id)} className="p-1.5 text-muted-foreground/50 hover:text-red-400 transition-colors">
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Márgenes Tab ─────────────────────────────────────────────

function MargenesTab({ margins }: { margins: ReturnType<typeof getProductMargins> }) {
  const chartData = margins.slice(0, 6).map((m) => ({
    name: m.productName.split(" ").slice(0, 2).join(" "),
    Margen: Math.round(m.margin),
    Ingresos: Math.round(m.revenue),
  }));

  return (
    <div className="px-4 space-y-4">
      {margins.length === 0 ? (
        <EmptyState icon="📊" title="Sin datos de margen" sub="Registrá ventas para ver el margen por producto." />
      ) : (
        <>
          <div className="bg-card border border-border rounded-2xl p-4">
            <p className="text-xs font-semibold text-muted-foreground mb-3">Margen % por producto</p>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={chartData} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 9, fill: "#6b7280" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: "#6b7280" }} axisLine={false} tickLine={false} width={70} />
                <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #2d2d2d", borderRadius: 10, fontSize: 11 }}
                  formatter={(v: number, name: string) => name === "Margen" ? `${v}%` : fmt(v)} />
                <Bar dataKey="Margen" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2">
            {margins.map((m, i) => (
              <div key={m.productId} className="bg-card border border-border rounded-xl px-4 py-3">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] text-muted-foreground/50 font-mono w-4">#{i + 1}</span>
                  <p className="text-xs font-semibold flex-1 truncate">{m.productName}</p>
                  <span className={cn("text-xs font-bold", m.margin >= 30 ? "text-emerald-400" : m.margin >= 15 ? "text-amber-400" : "text-red-400")}>
                    {m.margin.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 bg-secondary rounded-full overflow-hidden mb-2">
                  <div className={cn("h-full rounded-full", m.margin >= 30 ? "bg-emerald-400" : m.margin >= 15 ? "bg-amber-400" : "bg-red-400")}
                    style={{ width: `${Math.min(100, m.margin)}%` }} />
                </div>
                <div className="flex gap-4 text-[10px] text-muted-foreground">
                  <span>Ingresos: <strong className="text-foreground">{fmt(m.revenue)}</strong></span>
                  <span>CMV: <strong className="text-red-400">{fmt(m.cogs)}</strong></span>
                  <span>Ganancia: <strong className="text-emerald-400">{fmt(m.grossProfit)}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Expense Modal ─────────────────────────────────────────────

function ExpenseModal({ onSave, onClose }: {
  onSave: (data: Omit<Expense, "id" | "createdAt">) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<Omit<Expense, "id" | "createdAt">>({
    description: "", amount: 0, category: "otros", date: new Date().toISOString().split("T")[0],
    recurring: false, notes: "",
  });

  const categories = Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end justify-center">
      <div className="bg-card border-t border-border w-full max-w-lg rounded-t-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Nuevo gasto</h2>
          <button onClick={onClose} className="text-muted-foreground text-lg">✕</button>
        </div>
        <input type="text" placeholder="Descripción" value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
        <input type="number" placeholder="Monto ($)" value={form.amount || ""}
          onChange={(e) => setForm({ ...form, amount: parseFloat(e.target.value) || 0 })}
          className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
          className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-sm">
          {categories.map(([k, v]) => <option key={k} value={k}>{EXPENSE_CATEGORY_ICONS[k]} {v}</option>)}
        </select>
        <input type="date" value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
          className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={form.recurring}
            onChange={(e) => setForm({ ...form, recurring: e.target.checked })}
            className="w-4 h-4 rounded" />
          <span className="text-sm text-muted-foreground">Gasto recurrente mensual</span>
        </label>
        <button onClick={() => form.description && form.amount > 0 && onSave(form)}
          disabled={!form.description || form.amount <= 0}
          className="w-full py-3 bg-primary text-primary-foreground rounded-xl text-sm font-semibold disabled:opacity-50">
          Guardar gasto
        </button>
      </div>
    </div>
  );
}

// ── Shared sub-components ─────────────────────────────────────

function PnLCard({ label, value, sub, color, up }: {
  label: string; value: string; sub?: string; color?: string; up?: boolean;
}) {
  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-bold mt-1", color ?? "text-foreground")}>{value}</p>
      {sub && (
        <p className={cn("text-[10px] mt-0.5 flex items-center gap-0.5",
          up === true ? "text-emerald-400" : up === false ? "text-red-400" : "text-muted-foreground")}>
          {up === true ? <ArrowUpRight size={9} /> : up === false ? <ArrowDownRight size={9} /> : null}{sub}
        </p>
      )}
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={cn("w-2.5 h-2.5 rounded-sm", color)} />
      <span className="text-[10px] text-muted-foreground">{label}</span>
    </div>
  );
}

function EmptyState({ icon, title, sub }: { icon: string; title: string; sub: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <span className="text-4xl mb-3">{icon}</span>
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs text-muted-foreground mt-1 max-w-xs">{sub}</p>
    </div>
  );
}
