import { useState } from "react";
import { useStore } from "@/lib/store";
import { cn, MOVEMENT_LABELS, MOVEMENT_COLORS, MOVEMENT_BG, formatDate } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import { Trash2, ArrowUpDown, Search } from "lucide-react";
import type { MovementType } from "@/lib/types";

const ALL_TYPES: (MovementType | "todos")[] = ["todos", "entrada", "venta", "salida", "merma"];

const TYPE_DELTA: Record<MovementType, 1 | -1> = {
  entrada: 1,
  venta: -1,
  salida: -1,
  merma: -1,
};

export default function Movements() {
  const { movements, products, deleteMovement } = useStore();
  const [filter, setFilter] = useState<MovementType | "todos">("todos");
  const [search, setSearch] = useState("");
  const [sortDesc, setSortDesc] = useState(true);

  const filtered = movements
    .filter((m) => filter === "todos" || m.type === filter)
    .filter((m) => !search || m.productName.toLowerCase().includes(search.toLowerCase()) || m.notes.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return sortDesc ? diff : -diff;
    });

  const totalEntrada = movements.filter((m) => m.type === "entrada").reduce((s, m) => s + m.quantity, 0);
  const totalVenta = movements.filter((m) => m.type === "venta").reduce((s, m) => s + m.quantity, 0);
  const totalMerma = movements.filter((m) => m.type === "merma").reduce((s, m) => s + m.quantity, 0);

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Este movimiento será eliminado. El stock no se revertirá automáticamente.", variant: "danger" });
    if (!ok) return;
    await deleteMovement(id);
    toast.success("Movimiento eliminado");
  }

  return (
    <div className="page-transition">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">Movimientos</h1>
          <button
            onClick={() => setSortDesc((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-secondary border border-border text-muted-foreground text-xs font-medium rounded-xl"
          >
            <ArrowUpDown size={13} />
            {sortDesc ? "Más reciente" : "Más antiguo"}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <MiniStat label="Entradas" value={totalEntrada} color="text-emerald-400" />
          <MiniStat label="Ventas" value={totalVenta} color="text-emerald-400" />
          <MiniStat label="Mermas" value={totalMerma} color="text-red-400" />
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar por producto o nota..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 bg-secondary border border-border rounded-xl text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {ALL_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={cn(
                "px-3 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-all",
                filter === t
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-secondary border-border text-muted-foreground"
              )}
            >
              {t === "todos" ? "Todos" : MOVEMENT_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pb-4 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-muted-foreground">Sin movimientos registrados</p>
          </div>
        ) : (
          filtered.map((m) => {
            const delta = TYPE_DELTA[m.type];
            return (
              <div key={m.id} className={cn("flex items-center gap-3 px-4 py-3 rounded-2xl border", MOVEMENT_BG[m.type])}>
                <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center text-base font-bold flex-shrink-0", MOVEMENT_COLORS[m.type])}>
                  {delta > 0 ? "↑" : "↓"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold truncate">{m.productName || "Producto desconocido"}</p>
                    <span className={cn("text-sm font-bold flex-shrink-0", MOVEMENT_COLORS[m.type])}>
                      {delta > 0 ? "+" : "-"}{m.quantity}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">{MOVEMENT_LABELS[m.type]}</span>
                      {m.notes && <span className="text-xs text-muted-foreground truncate max-w-[120px]">· {m.notes}</span>}
                    </div>
                    <span className="text-xs text-muted-foreground flex-shrink-0">{formatDate(m.date)}</span>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(m.id)}
                  className="p-1.5 text-muted-foreground/50 hover:text-red-400 transition-colors flex-shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-card border border-border rounded-xl px-3 py-2 text-center">
      <p className={cn("text-base font-bold", color)}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
