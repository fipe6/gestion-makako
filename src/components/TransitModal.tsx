import { useState } from "react";
import { X } from "lucide-react";
import { useStore } from "@/lib/store";
import { getCurrentDate } from "@/lib/utils";
import type { TransitOrder, TransitStatus } from "@/lib/types";

interface Props {
  onClose: () => void;
  order?: TransitOrder;
}

export default function TransitModal({ onClose, order }: Props) {
  const { products, addTransitOrder, updateTransitOrder } = useStore();
  const [productId, setProductId] = useState(order?.productId ?? "");
  const [productName, setProductName] = useState(order?.productName ?? "");
  const [supplier, setSupplier] = useState(order?.supplier ?? "");
  const [quantity, setQuantity] = useState(String(order?.quantity ?? ""));
  const [estimatedArrival, setEstimatedArrival] = useState(order?.estimatedArrival ?? "");
  const [status, setStatus] = useState<TransitStatus>(order?.status ?? "en_camino");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handleProductChange(id: string) {
    setProductId(id);
    if (id) {
      const p = products.find((p) => p.id === id);
      if (p) setProductName(p.name);
    } else {
      setProductName("");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const name = productId
      ? (products.find((p) => p.id === productId)?.name ?? productName)
      : productName;
    if (!name.trim()) { setError("Nombre del producto requerido"); return; }
    if (!parseInt(quantity) || parseInt(quantity) <= 0) { setError("Cantidad inválida"); return; }
    setSaving(true);
    try {
      const data = {
        productId: productId || null,
        productName: name.trim(),
        supplier,
        quantity: parseInt(quantity),
        estimatedArrival,
        status,
        notes,
      };
      if (order) {
        await updateTransitOrder(order.id, data);
      } else {
        await addTransitOrder(data);
      }
      onClose();
    } catch {
      setError("Error al guardar.");
      setSaving(false);
    }
  }

  const inputClass = "w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary";
  const labelClass = "text-xs text-muted-foreground font-medium mb-1.5 block";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-card rounded-t-2xl shadow-2xl"
        style={{ maxHeight: "90dvh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-card flex items-center justify-between p-5 pb-4 border-b border-border z-10">
          <h2 className="text-lg font-semibold">{order ? "Editar Pedido" : "Nuevo Pedido en Tránsito"}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 pb-8">
          <div>
            <label className={labelClass}>Producto del inventario (opcional)</label>
            <select
              value={productId}
              onChange={(e) => handleProductChange(e.target.value)}
              className={inputClass}
            >
              <option value="">Producto nuevo / no registrado</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {!productId && (
            <div>
              <label className={labelClass}>Nombre del producto *</label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Ej: Whey Protein 1kg Chocolate"
                autoFocus
                className={inputClass}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Cantidad</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Llegada estimada</label>
              <input
                type="date"
                value={estimatedArrival}
                min={getCurrentDate()}
                onChange={(e) => setEstimatedArrival(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Proveedor</label>
            <input
              type="text"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Nombre del proveedor"
              className={inputClass}
            />
          </div>

          {order && (
            <div>
              <label className={labelClass}>Estado</label>
              <div className="grid grid-cols-3 gap-2">
                {(["en_camino", "recibido", "cancelado"] as TransitStatus[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`py-2 px-2 rounded-xl border text-xs font-medium transition-all ${
                      status === s
                        ? s === "en_camino" ? "border-blue-500 bg-blue-500/10 text-blue-400"
                          : s === "recibido" ? "border-emerald-500 bg-emerald-500/10 text-emerald-400"
                          : "border-slate-500 bg-slate-500/10 text-slate-400"
                        : "border-border text-muted-foreground bg-secondary/50"
                    }`}
                  >
                    {s === "en_camino" ? "En camino" : s === "recibido" ? "Recibido" : "Cancelado"}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className={labelClass}>Notas (opcional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Referencia de pedido, condiciones..."
              className={inputClass}
            />
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm transition-all active:scale-95 disabled:opacity-50"
          >
            {saving ? "Guardando..." : order ? "Guardar cambios" : "Registrar Pedido"}
          </button>
        </form>
      </div>
    </div>
  );
}
