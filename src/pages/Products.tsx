import { useState, useCallback } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { useStore } from "@/lib/store";
import { cn, formatCurrency, calcMargin } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import { getStockDaysRemaining, getStockAlert } from "@/lib/types";
import ProductModal from "@/components/ProductModal";
import MovementModal from "@/components/MovementModal";
import { Plus, Search, Package, Edit3, Trash2, Filter, Layers } from "lucide-react";
import type { Product } from "@/lib/types";
import type { PaymentMethod } from "@/lib/types";

// ── Categoría → emoji ─────────────────────────────────────────
const CATEGORY_EMOJI: Record<string, string> = {
  "Proteína":    "🥛",
  "Creatina":    "⚡",
  "Pre-Workout": "🔥",
  "BCAA":        "💊",
  "Quemador":    "🔥",
  "Vitaminas":   "🌿",
  "Barras":      "🍫",
  "Accesorios":  "🎽",
};

// ── Productos demo para carga rápida ──────────────────────────
const QUICK_DEMO = [
  {
    name: "Creatina Grizzly 300g", category: "Creatina", brand: "Grizzly Bear",
    flavor: "Neutro", description: "Monohidrato de creatina pura Creapure®. 60 servicios de 5g.",
    costPrice: 11500, salePrice: 19500, stock: 25, minStock: 8,
    supplier: "SupFit Distribución", supplierLeadTime: 7,
    imageUrl: "https://placehold.co/400x400/1c1410/D4913A?text=Creatina%0AGrizzly",
  },
  {
    name: "Creatina Inner Armour 300g", category: "Creatina", brand: "Inner Armour",
    flavor: "Neutro", description: "Creatina micronizada de alta pureza y solubilidad.",
    costPrice: 9800, salePrice: 16500, stock: 18, minStock: 6,
    supplier: "SupFit Distribución", supplierLeadTime: 7,
    imageUrl: "https://placehold.co/400x400/0e1c14/4ade80?text=Inner%0AArmour",
  },
  {
    name: "Proteína Whey Gold 5lb", category: "Proteína", brand: "Optimum Nutrition",
    flavor: "Chocolate", description: "24g proteína por servicio. 74 servicios. Whey concentrate + isolate.",
    costPrice: 38000, salePrice: 65000, stock: 22, minStock: 5,
    supplier: "NutriImport SA", supplierLeadTime: 14,
    imageUrl: "https://placehold.co/400x400/1a0e0e/ef4444?text=Proteína%0AWhey+5lb",
  },
  {
    name: "Pre-Workout C4 Original 390g", category: "Pre-Workout", brand: "Cellucor",
    flavor: "Fruit Punch", description: "Beta-alanina, arginina y cafeína. 30 servicios explosivos.",
    costPrice: 21000, salePrice: 36000, stock: 12, minStock: 5,
    supplier: "NutriImport SA", supplierLeadTime: 14,
    imageUrl: "https://placehold.co/400x400/1a0a0e/f97316?text=C4+Pre%0AWorkout",
  },
];

type SortKey = "name" | "stock" | "days" | "margin";
type ViewMode = "grid" | "list";

export default function Products() {
  usePageTracking("productos", "Productos");
  const { products, movements, deleteProduct, addProduct } = useStore();
  const [search, setSearch]             = useState("");
  const [sortKey, setSortKey]           = useState<SortKey>("days");
  const [viewMode, setViewMode]         = useState<ViewMode>("grid");
  const [showModal, setShowModal]       = useState(false);
  const [editProduct, setEditProduct]   = useState<Product | undefined>();
  const [movementId, setMovementId]     = useState<string | undefined>();
  const [filterCritical, setFilterCritical] = useState(false);
  const [seeding, setSeeding]           = useState(false);

  const openNew  = useCallback(() => { setEditProduct(undefined); setShowModal(true); }, []);
  const openEdit = useCallback((p: Product) => { setEditProduct(p); setShowModal(true); }, []);

  const enriched = products.map((p) => {
    const days   = getStockDaysRemaining(p, movements);
    const alert  = getStockAlert(days);
    const margin = calcMargin(p.costPrice, p.salePrice);
    return { product: p, days, alert, margin };
  });

  const filtered = enriched.filter(({ product, alert }) => {
    const q = search.toLowerCase();
    const match = product.name.toLowerCase().includes(q) ||
      product.brand.toLowerCase().includes(q) ||
      product.category.toLowerCase().includes(q);
    const crit = !filterCritical || alert === "rojo" || alert === "amarillo";
    return match && crit;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortKey === "name")   return a.product.name.localeCompare(b.product.name);
    if (sortKey === "stock")  return a.product.stock - b.product.stock;
    if (sortKey === "days")   return (a.days ?? 9999) - (b.days ?? 9999);
    if (sortKey === "margin") return a.margin - b.margin;
    return 0;
  });

  async function handleDelete(id: string, name: string) {
    const ok = await confirmDialog({ message: `"${name}" será eliminado permanentemente.`, variant: "danger" });
    if (!ok) return;
    await deleteProduct(id);
    toast.success(`${name} eliminado`);
  }

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      for (const demo of QUICK_DEMO) {
        await addProduct(demo as Parameters<typeof addProduct>[0]);
      }
      toast.success("4 productos demo cargados");
    } catch {
      toast.error("Error al cargar demo");
    } finally {
      setSeeding(false);
    }
  }

  const criticalCount = enriched.filter((e) => e.alert === "rojo" || e.alert === "amarillo").length;
  const isEmpty       = products.length === 0;

  return (
    <div className="page-transition pb-32">

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Inventario</h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {products.length === 0
                ? "Sin productos todavía"
                : `${products.length} producto${products.length !== 1 ? "s" : ""}${criticalCount > 0 ? ` · ${criticalCount} con stock bajo` : ""}`
              }
            </p>
          </div>

          {/* Botón principal */}
          <button
            onClick={openNew}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground font-semibold text-sm rounded-2xl active:scale-95 transition-all shadow-lg shadow-primary/20"
          >
            <Plus size={16} strokeWidth={2.5} />
            Añadir
          </button>
        </div>

        {/* Barra de búsqueda */}
        {!isEmpty && (
          <>
            <div className="relative mb-3">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Buscar producto..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-secondary border border-border rounded-xl text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Filtros */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                onClick={() => setFilterCritical((v) => !v)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-all flex-shrink-0",
                  filterCritical ? "bg-red-500/15 border-red-500/30 text-red-400" : "bg-secondary border-border text-muted-foreground"
                )}
              >
                <Filter size={10} />
                Críticos
              </button>

              {(["days", "stock", "name", "margin"] as SortKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setSortKey(key)}
                  className={cn(
                    "px-3 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-all flex-shrink-0",
                    sortKey === key
                      ? "bg-primary/10 border-primary/30 text-primary"
                      : "bg-secondary border-border text-muted-foreground"
                  )}
                >
                  {key === "days" ? "Urgencia" : key === "stock" ? "Stock" : key === "name" ? "A–Z" : "Margen"}
                </button>
              ))}

              <div className="flex items-center border border-border rounded-xl overflow-hidden ml-auto flex-shrink-0">
                {(["grid", "list"] as ViewMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setViewMode(m)}
                    className={cn(
                      "px-2.5 py-1.5 text-xs transition-all",
                      viewMode === m ? "bg-primary/10 text-primary" : "text-muted-foreground"
                    )}
                  >
                    {m === "grid" ? "⊞" : "≡"}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Contenido ───────────────────────────────────────────── */}
      {isEmpty ? (
        /* Estado vacío — CTA muy prominente */
        <EmptyState onAdd={openNew} onDemo={handleSeedDemo} seeding={seeding} />
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
          <Search size={32} className="text-muted-foreground/20 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">Sin resultados para "{search}"</p>
          <button onClick={() => { setSearch(""); setFilterCritical(false); }} className="mt-3 text-xs text-primary">
            Limpiar filtros
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="px-4 pt-2 grid grid-cols-2 gap-3">
          {sorted.map(({ product, days, alert, margin }) => (
            <GridCard
              key={product.id}
              product={product}
              days={days}
              alert={alert}
              margin={margin}
              onEdit={() => openEdit(product)}
              onDelete={() => handleDelete(product.id, product.name)}
              onMovement={() => setMovementId(product.id)}
            />
          ))}
        </div>
      ) : (
        <div className="px-4 pt-2 space-y-2">
          {sorted.map(({ product, days, alert, margin }) => (
            <ListCard
              key={product.id}
              product={product}
              days={days}
              alert={alert}
              margin={margin}
              onEdit={() => openEdit(product)}
              onDelete={() => handleDelete(product.id, product.name)}
              onMovement={() => setMovementId(product.id)}
            />
          ))}
        </div>
      )}

      {/* ── FAB — Añadir producto ──────────────────────────────── */}
      {!isEmpty && (
        <button
          onClick={openNew}
          className="fixed bottom-[76px] right-4 z-40 flex items-center gap-2 px-4 py-3 rounded-2xl bg-primary text-primary-foreground font-semibold text-sm shadow-xl shadow-primary/30 active:scale-95 transition-all"
          aria-label="Añadir producto"
        >
          <Plus size={17} strokeWidth={2.5} />
          Añadir
        </button>
      )}

      {showModal && (
        <ProductModal
          onClose={() => { setShowModal(false); setEditProduct(undefined); }}
          product={editProduct}
        />
      )}

      {movementId && (
        <MovementModal
          onClose={() => setMovementId(undefined)}
          preselectedProductId={movementId}
        />
      )}
    </div>
  );
}

// ── Estado vacío ──────────────────────────────────────────────

function EmptyState({
  onAdd, onDemo, seeding
}: { onAdd: () => void; onDemo: () => void; seeding: boolean }) {
  return (
    <div className="flex flex-col items-center px-6 pt-10 pb-6">
      {/* Icono */}
      <div className="w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-5">
        <Package size={36} className="text-primary" strokeWidth={1.4} />
      </div>

      <h2 className="text-lg font-bold mb-2">Sin productos todavía</h2>
      <p className="text-sm text-muted-foreground text-center leading-relaxed mb-8 max-w-xs">
        Agregá tus productos para gestionar el inventario, controlar stock y registrar ventas.
      </p>

      {/* Botón principal — MUY visible */}
      <button
        onClick={onAdd}
        className="w-full py-4 rounded-2xl bg-primary text-primary-foreground font-bold text-base flex items-center justify-center gap-3 active:scale-[0.98] transition-all shadow-xl shadow-primary/25 mb-3"
      >
        <Plus size={20} strokeWidth={2.5} />
        Añadir primer producto
      </button>

      {/* Separador */}
      <div className="flex items-center gap-3 w-full my-1 mb-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-[11px] text-muted-foreground">o</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {/* Botón demo */}
      <button
        onClick={onDemo}
        disabled={seeding}
        className="w-full py-3.5 rounded-2xl bg-secondary border border-border text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-60"
      >
        <Layers size={16} className="text-muted-foreground" />
        {seeding ? "Cargando demo..." : "Cargar 4 productos demo"}
      </button>

      <p className="text-[11px] text-muted-foreground/50 mt-3 text-center">
        Los productos demo se pueden editar o eliminar luego
      </p>
    </div>
  );
}

// ── Grid Card ─────────────────────────────────────────────────

type CardProps = {
  product: Product;
  days: number | null;
  alert: ReturnType<typeof getStockAlert>;
  margin: number;
  onEdit: () => void;
  onDelete: () => void;
  onMovement: () => void;
};

function GridCard({ product, days, alert, margin, onEdit, onDelete, onMovement }: CardProps) {
  const [expanded, setExpanded] = useState(false);
  const emoji = CATEGORY_EMOJI[product.category] ?? "📦";

  const alertBorder = alert === "rojo" ? "border-red-500/35" : alert === "amarillo" ? "border-amber-500/35" : "border-border";
  const stockBadgeCls = alert === "rojo"
    ? "bg-red-500/15 text-red-400"
    : alert === "amarillo"
    ? "bg-amber-500/15 text-amber-400"
    : "bg-emerald-500/10 text-emerald-400";

  return (
    <div className={cn("bg-card border rounded-2xl overflow-hidden flex flex-col transition-all", alertBorder)}>
      {/* Foto / avatar */}
      <button
        type="button"
        className="w-full h-36 bg-secondary flex items-center justify-center relative flex-shrink-0"
        onClick={() => setExpanded((v) => !v)}
      >
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        ) : (
          <span className="text-4xl select-none">{emoji}</span>
        )}
        <div className={cn("absolute top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-bold", stockBadgeCls)}>
          {product.stock} u.
        </div>
      </button>

      {/* Datos */}
      <div className="p-3 flex-1">
        <p className="text-[13px] font-bold leading-tight">{product.name}</p>
        {product.brand && (
          <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{product.brand}</p>
        )}
        <div className="flex items-center justify-between mt-2">
          <p className="text-sm font-bold">{formatCurrency(product.salePrice)}</p>
          <span className={cn(
            "text-[10px] font-semibold px-1.5 py-0.5 rounded-lg",
            margin >= 40 ? "bg-emerald-500/10 text-emerald-400"
            : margin >= 20 ? "bg-amber-500/10 text-amber-400"
            : "bg-red-500/10 text-red-400"
          )}>
            {margin}%
          </span>
        </div>
        {days !== null && (
          <p className="text-[10px] text-muted-foreground mt-1">~{days}d · mín {product.minStock}</p>
        )}
      </div>

      {/* Acciones expandidas */}
      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-border/60 space-y-2">
          {product.description && (
            <p className="text-[11px] text-muted-foreground leading-snug">{product.description}</p>
          )}
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <p className="text-muted-foreground">Costo</p>
              <p className="font-semibold">{formatCurrency(product.costPrice)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">En stock</p>
              <p className="font-semibold">{formatCurrency(product.stock * product.costPrice)}</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={onMovement}
              className="flex-1 py-1.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-[11px] font-semibold active:scale-95 transition-all"
            >
              + Stock
            </button>
            <button
              onClick={onEdit}
              className="p-1.5 rounded-xl bg-secondary border border-border text-muted-foreground active:scale-95 transition-all"
            >
              <Edit3 size={13} />
            </button>
            <button
              onClick={onDelete}
              className="p-1.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 active:scale-95 transition-all"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-[9px] text-muted-foreground/40 py-1.5 border-t border-border/40 hover:text-muted-foreground transition-colors"
      >
        {expanded ? "▲" : "▼"}
      </button>
    </div>
  );
}

// ── List Card ─────────────────────────────────────────────────

function ListCard({ product, days, alert, margin, onEdit, onDelete, onMovement }: CardProps) {
  const [expanded, setExpanded] = useState(false);
  const emoji = CATEGORY_EMOJI[product.category] ?? "📦";

  const alertColor  = alert === "rojo" ? "text-red-400" : alert === "amarillo" ? "text-amber-400" : "text-emerald-400";
  const borderColor = alert === "rojo" ? "border-red-500/25" : alert === "amarillo" ? "border-amber-500/25" : "border-border";

  return (
    <div className={cn("bg-card border rounded-2xl overflow-hidden", borderColor)}>
      <div
        className="flex items-center gap-3 px-4 py-3.5 cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="w-11 h-11 rounded-xl bg-secondary border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt="" className="w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          ) : (
            <span className="text-xl">{emoji}</span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold truncate">{product.name}</p>
          <p className="text-[10px] text-muted-foreground truncate">
            {[product.brand, product.category, product.flavor].filter(Boolean).join(" · ")}
          </p>
          <div className="flex items-center gap-3 mt-0.5">
            <span className={cn("text-xs font-bold", alertColor)}>
              {product.stock} u.{days !== null ? ` · ~${days}d` : ""}
            </span>
            <span className="text-xs text-muted-foreground">{formatCurrency(product.salePrice)}</span>
            <span className={cn("text-[10px] font-medium",
              margin >= 40 ? "text-emerald-400" : margin >= 20 ? "text-amber-400" : "text-red-400"
            )}>
              {margin}%
            </span>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 border-t border-border space-y-3">
          {product.description && (
            <p className="text-xs text-muted-foreground pt-3 leading-snug">{product.description}</p>
          )}
          <div className="grid grid-cols-2 gap-3 pt-3 text-xs">
            <div><p className="text-muted-foreground">Costo</p><p className="font-semibold mt-0.5">{formatCurrency(product.costPrice)}</p></div>
            <div><p className="text-muted-foreground">Valor en stock</p><p className="font-semibold mt-0.5">{formatCurrency(product.stock * product.costPrice)}</p></div>
            <div><p className="text-muted-foreground">Stock mínimo</p><p className="font-semibold mt-0.5">{product.minStock} u.</p></div>
            {product.brand && (
              <div><p className="text-muted-foreground">Marca</p><p className="font-semibold mt-0.5 truncate">{product.brand}</p></div>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={onMovement}
              className="flex-1 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-semibold active:scale-95 transition-all"
            >
              + Movimiento de stock
            </button>
            <button onClick={onEdit}   className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground active:scale-95 transition-all"><Edit3 size={15} /></button>
            <button onClick={onDelete} className="p-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 active:scale-95 transition-all"><Trash2 size={15} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
