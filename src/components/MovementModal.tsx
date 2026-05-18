import { useState } from "react";
import { X } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn, MOVEMENT_LABELS, getCurrentDate } from "@/lib/utils";
import type { MovementType } from "@/lib/types";

interface Props {
  onClose: () => void;
  preselectedProductId?: string;
}

const MOVEMENT_TYPES: MovementType[] = ["entrada", "salida", "venta", "merma"];

const TYPE_COLORS: Record<MovementType, string> = {
  entrada: "border-emerald-500 bg-emerald-500/10 text-emerald-400",
  venta: "border-emerald-500 bg-emerald-500/10 text-emerald-400",
  salida: "border-amber-500 bg-amber-500/10 text-amber-400",
  merma: "border-red-500 bg-red-500/10 text-red-400",
};

export default function MovementModal({ onClose, preselectedProductId }: Props) {
  const { products, addMovement } = useStore();
  const [type, setType] = useState<MovementType>("entrada");
  const [productId, setProductId] = useState(preselectedProductId ?? "");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(getCurrentDate());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) { setError("Selecciona un producto"); return; }
    const qty = parseInt(quantity);
    if (!qty || qty <= 0) { setError("Cantidad inválida"); return; }
    setSaving(true);
    try {
      await addMovement({ productId, type, quantity: qty, notes, date });
      onClose();
    } catch {
      setError("Error al guardar. Revisá la conexión.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg bg-card rounded-t-2xl p-5 pb-8 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold">Registrar Movimiento</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-2 block">Tipo</label>
            <div className="grid grid-cols-2 gap-2">
              {MOVEMENT_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={cn(
                    "py-2 px-3 rounded-xl border text-sm font-medium transition-all",
                    type === t ? TYPE_COLORS[t] : "border-border text-muted-foreground bg-secondary/50"
                  )}
                >
                  {MOVEMENT_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Producto</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Seleccionar producto...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} — Stock: {p.stock}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Cantidad</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0"
                autoFocus
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Fecha</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Notas (opcional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Lote #42, cliente mayorista..."
              className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm transition-all active:scale-95 disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Registrar Movimiento"}
          </button>
        </form>
      </div>
    </div>
  );
}
