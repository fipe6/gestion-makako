import { useState } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, formatCurrency, formatCurrencyCompact, formatDate } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import { ShoppingCart, TrendingUp, Trash2, Search } from "lucide-react";
import type { PaymentMethod } from "@/lib/types";

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  mercadopago: "Mercado Pago",
  debito: "Débito",
  credito: "Crédito",
};

const PAYMENT_COLORS: Record<PaymentMethod, string> = {
  efectivo: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  transferencia: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  mercadopago: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  debito: "text-purple-400 bg-purple-500/10 border-purple-500/20",
  credito: "text-orange-400 bg-orange-500/10 border-orange-500/20",
};

type Period = "hoy" | "semana" | "mes" | "todo";

export default function Sales() {
  usePageTracking("ventas", "Ventas");
  const { sales, deleteSale } = useStore();
  const [period, setPeriod] = useState<Period>("hoy");
  const [search, setSearch] = useState("");

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const filtered = sales.filter((s) => {
    const d = new Date(s.date + "T12:00:00");
    const matchPeriod =
      period === "todo" ? true :
      period === "hoy" ? s.date === todayStr :
      period === "semana" ? d >= weekAgo :
      d >= monthStart;
    const matchSearch = !search ||
      s.productName.toLowerCase().includes(search.toLowerCase()) ||
      PAYMENT_LABELS[s.paymentMethod].toLowerCase().includes(search.toLowerCase());
    return matchPeriod && matchSearch;
  });

  const totalRevenue = filtered.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalProfit = filtered.reduce((sum, s) => sum + s.profit, 0);
  const totalUnits = filtered.reduce((sum, s) => sum + s.quantity, 0);
  const avgMargin = totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 100) : 0;

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "El registro de venta será eliminado. El stock no se revertirá automáticamente.", variant: "danger" });
    if (!ok) return;
    await deleteSale(id);
    toast.success("Venta eliminada");
  }

  const PERIODS: { value: Period; label: string }[] = [
    { value: "hoy", label: "Hoy" },
    { value: "semana", label: "7 días" },
    { value: "mes", label: "Este mes" },
    { value: "todo", label: "Todo" },
  ];

  return (
    <div className="page-transition">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3 space-y-3">
        <h1 className="text-xl font-bold tracking-tight">Ventas</h1>

        <div className="flex gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={cn(
                "flex-1 py-1.5 rounded-xl border text-xs font-medium transition-all",
                period === p.value
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-secondary border-border text-muted-foreground"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SummaryCard label="Ingresos" value={formatCurrencyCompact(totalRevenue)} color="text-emerald-400" sub={`${totalUnits} unidades`} />
          <SummaryCard label="Utilidad" value={formatCurrencyCompact(totalProfit)} color="text-primary" sub={`${avgMargin}% margen`} />
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar por producto o método..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 bg-secondary border border-border rounded-xl text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      <div className="px-4 pb-4 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <ShoppingCart size={48} className="text-muted-foreground/30 mb-4" />
            <p className="text-sm font-medium text-muted-foreground">
              {search ? "Sin resultados" : "Sin ventas en este período"}
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Usá el botón + para registrar una venta
            </p>
          </div>
        ) : (
          filtered.map((sale) => (
            <div key={sale.id} className="bg-card border border-border rounded-2xl px-4 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{sale.productName}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {sale.quantity} u. × {formatCurrency(sale.salePrice)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <p className="text-sm font-bold text-emerald-400">{formatCurrency(sale.totalRevenue)}</p>
                  <p className="text-xs text-primary">+{formatCurrency(sale.profit)}</p>
                </div>
              </div>

              <div className="flex items-center justify-between mt-2.5 pt-2.5 border-t border-border">
                <div className="flex items-center gap-2">
                  <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", PAYMENT_COLORS[sale.paymentMethod])}>
                    {PAYMENT_LABELS[sale.paymentMethod]}
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDate(sale.date)}</span>
                </div>
                <button
                  onClick={() => handleDelete(sale.id)}
                  className="p-1 text-muted-foreground/40 hover:text-red-400 transition-colors"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function SummaryCard({ label, value, color, sub }: { label: string; value: string; color: string; sub: string }) {
  return (
    <div className="bg-card border border-border rounded-2xl px-4 py-3">
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <p className={cn("text-xl font-bold", color)}>{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
    </div>
  );
}
