import { useState } from "react";
import { useStore } from "@/lib/store";
import { cn, TRANSIT_LABELS, TRANSIT_COLORS, formatDateLong } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import TransitModal from "@/components/TransitModal";
import { Plus, Truck, Edit3, Trash2, CheckCircle2, XCircle } from "lucide-react";
import type { TransitOrder, TransitStatus } from "@/lib/types";

const STATUS_FILTERS: (TransitStatus | "todos")[] = ["todos", "en_camino", "recibido", "cancelado"];

export default function Transit() {
  const { transitOrders, updateTransitOrder, deleteTransitOrder } = useStore();
  const [filter, setFilter] = useState<TransitStatus | "todos">("en_camino");
  const [showModal, setShowModal] = useState(false);
  const [editOrder, setEditOrder] = useState<TransitOrder | undefined>();

  const filtered = transitOrders.filter((o) => filter === "todos" || o.status === filter);

  const inTransit = transitOrders.filter((o) => o.status === "en_camino");
  const totalUnits = inTransit.reduce((sum, o) => sum + o.quantity, 0);

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Este pedido en tránsito será eliminado permanentemente.", variant: "danger" });
    if (!ok) return;
    await deleteTransitOrder(id);
    toast.success("Pedido eliminado");
  }

  async function quickStatus(id: string, status: TransitStatus) {
    await updateTransitOrder(id, { status });
  }

  return (
    <div className="page-transition">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 pt-5 pb-3 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Tránsito</h1>
            {inTransit.length > 0 && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {inTransit.length} pedido{inTransit.length !== 1 ? "s" : ""} · {totalUnits} unidades en camino
              </p>
            )}
          </div>
          <button
            onClick={() => { setEditOrder(undefined); setShowModal(true); }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-sm font-semibold rounded-xl transition-all active:scale-95"
          >
            <Plus size={15} />
            Nuevo pedido
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={cn(
                "px-3 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-all",
                filter === s
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-secondary border-border text-muted-foreground"
              )}
            >
              {s === "todos" ? "Todos" : TRANSIT_LABELS[s]}
              {s === "en_camino" && inTransit.length > 0 && (
                <span className="ml-1.5 bg-blue-500/20 text-blue-400 text-[10px] px-1.5 py-0.5 rounded-full">
                  {inTransit.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pb-4 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Truck size={48} className="text-muted-foreground/30 mb-4" />
            <p className="text-sm font-medium text-muted-foreground">
              {filter === "en_camino" ? "No hay pedidos en tránsito" : "Sin pedidos en esta categoría"}
            </p>
            <button
              onClick={() => { setEditOrder(undefined); setShowModal(true); }}
              className="mt-4 px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl"
            >
              Registrar pedido
            </button>
          </div>
        ) : (
          filtered.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onEdit={() => { setEditOrder(order); setShowModal(true); }}
              onDelete={() => handleDelete(order.id)}
              onMarkReceived={() => quickStatus(order.id, "recibido")}
              onMarkCancelled={() => quickStatus(order.id, "cancelado")}
            />
          ))
        )}
      </div>

      {showModal && (
        <TransitModal
          onClose={() => { setShowModal(false); setEditOrder(undefined); }}
          order={editOrder}
        />
      )}
    </div>
  );
}

function OrderCard({
  order, onEdit, onDelete, onMarkReceived, onMarkCancelled
}: {
  order: TransitOrder;
  onEdit: () => void;
  onDelete: () => void;
  onMarkReceived: () => void;
  onMarkCancelled: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const isActive = order.status === "en_camino";

  const daysUntil = order.estimatedArrival
    ? Math.ceil((new Date(order.estimatedArrival + "T12:00:00").getTime() - Date.now()) / 86400000)
    : null;

  return (
    <div className={cn("bg-card border rounded-2xl overflow-hidden", TRANSIT_COLORS[order.status].split(" ").slice(2).join(" ") || "border-border")}>
      <div className="px-4 py-3.5 cursor-pointer" onClick={() => setExpanded((v) => !v)}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate">{order.productName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {order.quantity} unidades · {order.supplier || "Sin proveedor"}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full border", TRANSIT_COLORS[order.status])}>
              {TRANSIT_LABELS[order.status]}
            </span>
            {daysUntil !== null && isActive && (
              <span className={cn(
                "text-xs font-medium",
                daysUntil <= 0 ? "text-emerald-400" : daysUntil <= 3 ? "text-amber-400" : "text-muted-foreground"
              )}>
                {daysUntil <= 0 ? "Llega hoy" : `${daysUntil}d`}
              </span>
            )}
          </div>
        </div>

        {order.estimatedArrival && (
          <p className="text-xs text-muted-foreground mt-1.5">
            Llegada estimada: <span className="text-foreground font-medium">{formatDateLong(order.estimatedArrival)}</span>
          </p>
        )}
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t border-border space-y-3">
          {order.notes && (
            <p className="text-xs text-muted-foreground bg-secondary rounded-xl px-3 py-2">{order.notes}</p>
          )}

          {isActive && (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onMarkReceived}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold"
              >
                <CheckCircle2 size={14} />
                Recibido
              </button>
              <button
                onClick={onMarkCancelled}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-400 text-xs font-semibold"
              >
                <XCircle size={14} />
                Cancelar
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={onEdit}
              className="flex-1 py-2 rounded-xl bg-secondary border border-border text-muted-foreground text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <Edit3 size={13} />
              Editar
            </button>
            <button
              onClick={onDelete}
              className="p-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
