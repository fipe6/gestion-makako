import { useState } from "react";
import { useStore } from "@/lib/store";
import {
  formatCurrency,
  isCriticalStock,
  calcDaysRemaining,
  cn,
} from "@/lib/utils";
import { Plus, X, Package, AlertTriangle, Edit3, Trash2, ChevronDown } from "lucide-react";
import type { Product } from "@/lib/types";

interface ProductFormData {
  name: string;
  stock: string;
  costPrice: string;
  salePrice: string;
  lowStockAlert: string;
  dailySalesAverage: string;
}

const EMPTY_FORM: ProductFormData = {
  name: "",
  stock: "",
  costPrice: "",
  salePrice: "",
  lowStockAlert: "5",
  dailySalesAverage: "1",
};

export default function Inventory() {
  const { state, addProduct, updateProduct, deleteProduct } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormData>(EMPTY_FORM);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const criticalCount = state.products.filter(isCriticalStock).length;
  const totalValue = state.products.reduce((acc, p) => acc + p.stock * p.costPrice, 0);

  function openAdd() {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
  }

  function openEdit(p: Product) {
    setForm({
      name: p.name,
      stock: String(p.stock),
      costPrice: String(p.costPrice),
      salePrice: String(p.salePrice),
      lowStockAlert: String(p.lowStockAlert),
      dailySalesAverage: String(p.dailySalesAverage),
    });
    setEditingId(p.id);
    setShowForm(true);
  }

  function handleSave() {
    const data = {
      name: form.name,
      stock: parseFloat(form.stock) || 0,
      costPrice: parseFloat(form.costPrice) || 0,
      salePrice: parseFloat(form.salePrice) || 0,
      lowStockAlert: parseFloat(form.lowStockAlert) || 5,
      dailySalesAverage: parseFloat(form.dailySalesAverage) || 1,
    };
    if (!data.name) return;
    if (editingId) {
      updateProduct(editingId, data);
    } else {
      addProduct(data);
    }
    setShowForm(false);
  }

  const sorted = [...state.products].sort((a, b) => {
    const aC = isCriticalStock(a) ? 0 : 1;
    const bC = isCriticalStock(b) ? 0 : 1;
    return aC - bC || a.stock - b.stock;
  });

  return (
    <div className="page-transition px-4 pt-5 pb-4 space-y-4 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Inventario</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{state.products.length} productos</p>
        </div>
        <button
          data-testid="button-add-product"
          onClick={openAdd}
          className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium transition-all active:scale-95"
        >
          <Plus size={15} /> Agregar
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-2xl p-4">
          <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mb-1">Valor stock</p>
          <p className="text-lg font-bold text-foreground font-mono">{formatCurrency(totalValue)}</p>
        </div>
        <div className={cn(
          "rounded-2xl p-4 border",
          criticalCount > 0 ? "bg-red-500/8 border-red-500/25" : "bg-card border-border"
        )}>
          <p className={cn("text-[10px] font-medium uppercase tracking-wider mb-1", criticalCount > 0 ? "text-red-400" : "text-muted-foreground")}>
            Críticos
          </p>
          <div className="flex items-center gap-1.5">
            {criticalCount > 0 && <AlertTriangle size={14} className="text-red-400" />}
            <p className={cn("text-lg font-bold font-mono", criticalCount > 0 ? "text-red-400" : "text-foreground")}>
              {criticalCount}
            </p>
          </div>
        </div>
      </div>

      {/* Product list */}
      <div className="space-y-2">
        {sorted.map((p) => {
          const critical = isCriticalStock(p);
          const days = calcDaysRemaining(p);
          const isExpanded = expandedId === p.id;
          const margin = p.salePrice > 0 ? ((p.salePrice - p.costPrice) / p.salePrice * 100).toFixed(0) : "0";

          return (
            <div
              key={p.id}
              data-testid={`product-${p.id}`}
              className={cn(
                "bg-card border rounded-2xl overflow-hidden transition-all",
                critical ? "border-red-500/30" : "border-border"
              )}
            >
              {/* Main row */}
              <button
                className="w-full flex items-center gap-3 p-4 text-left"
                onClick={() => setExpandedId(isExpanded ? null : p.id)}
              >
                <div className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                  critical ? "bg-red-500/15" : "bg-muted"
                )}>
                  <Package size={14} className={critical ? "text-red-400" : "text-muted-foreground"} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{p.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={cn("text-xs font-mono font-bold", critical ? "text-red-400" : "text-foreground")}>
                      {p.stock} ud.
                    </span>
                    {days !== null && (
                      <span className="text-[10px] text-muted-foreground">~{days} días</span>
                    )}
                    {critical && (
                      <span className="text-[10px] text-red-400 font-medium pulse-soft">CRÍTICO</span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-foreground">{formatCurrency(p.salePrice)}</p>
                  <p className="text-[10px] text-muted-foreground">{margin}% margen</p>
                </div>
                <ChevronDown size={14} className={cn("text-muted-foreground transition-transform shrink-0", isExpanded && "rotate-180")} />
              </button>

              {/* Expanded details */}
              {isExpanded && (
                <div className="px-4 pb-4 border-t border-border pt-3">
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Costo</p>
                      <p className="text-sm font-semibold text-foreground">{formatCurrency(p.costPrice)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Precio</p>
                      <p className="text-sm font-semibold text-foreground">{formatCurrency(p.salePrice)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Alerta</p>
                      <p className="text-sm font-semibold text-foreground">{p.lowStockAlert} ud.</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      data-testid={`button-edit-product-${p.id}`}
                      onClick={() => openEdit(p)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-muted rounded-xl text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <Edit3 size={13} /> Editar
                    </button>
                    <button
                      data-testid={`button-delete-product-${p.id}`}
                      onClick={() => deleteProduct(p.id)}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 bg-red-500/10 rounded-xl text-sm text-red-400 hover:bg-red-500/20 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {state.products.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Package size={32} className="mb-3 opacity-30" />
            <p className="text-sm">No hay productos</p>
            <p className="text-xs mt-1">Toca "Agregar" para crear uno</p>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && setShowForm(false)}
        >
          <div className="w-full max-w-lg bg-card rounded-t-2xl border-t border-x border-border shadow-2xl" style={{ maxHeight: "90dvh", overflowY: "auto" }}>
            <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
              <h2 className="font-semibold">{editingId ? "Editar producto" : "Nuevo producto"}</h2>
              <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground p-1">
                <X size={20} />
              </button>
            </div>
            <div className="p-4 space-y-4">
              {[
                { key: "name", label: "Nombre", placeholder: "Proteína Whey 1kg", type: "text" },
                { key: "stock", label: "Stock disponible (ud.)", placeholder: "10", type: "number" },
                { key: "costPrice", label: "Costo de compra ($)", placeholder: "18000", type: "number" },
                { key: "salePrice", label: "Precio de venta ($)", placeholder: "45000", type: "number" },
                { key: "lowStockAlert", label: "Alerta stock bajo (ud.)", placeholder: "5", type: "number" },
                { key: "dailySalesAverage", label: "Ventas diarias promedio", placeholder: "2", type: "number" },
              ].map(({ key, label, placeholder, type }) => (
                <div key={key}>
                  <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1.5 block">{label}</label>
                  <input
                    data-testid={`input-product-${key}`}
                    type={type}
                    placeholder={placeholder}
                    value={form[key as keyof ProductFormData]}
                    onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    className="w-full px-4 py-3 bg-muted border border-input rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              ))}
              <button
                data-testid="button-save-product"
                onClick={handleSave}
                disabled={!form.name}
                className="w-full py-4 bg-primary text-primary-foreground rounded-xl font-semibold disabled:opacity-40 transition-all active:scale-[0.98]"
              >
                {editingId ? "Guardar cambios" : "Crear producto"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
