import { useState } from "react";
import { X, CheckCircle2, ShoppingCart, AlertCircle, MessageSquare } from "lucide-react";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { cn, formatCurrency, getCurrentDate } from "@/lib/utils";
import { notifyNuevaVenta } from "@/lib/whatsapp";
import { useWhatsAppAlerts } from "@/lib/useWhatsAppAlerts";
import type { PaymentMethod } from "@/lib/types";

interface Props {
  onClose: () => void;
  preselectedProductId?: string;
}

const PAYMENT_METHODS: { value: PaymentMethod; label: string; icon: string }[] = [
  { value: "efectivo",       label: "Efectivo",      icon: "💵" },
  { value: "transferencia",  label: "Transferencia", icon: "🏦" },
  { value: "mercadopago",    label: "Mercado Pago",  icon: "💙" },
  { value: "debito",         label: "Débito",        icon: "💳" },
  { value: "credito",        label: "Crédito",       icon: "💳" },
];

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  efectivo: "Efectivo", transferencia: "Transferencia",
  mercadopago: "Mercado Pago", debito: "Débito", credito: "Crédito",
};

type Step = "form" | "confirm" | "success";

export default function SaleModal({ onClose, preselectedProductId }: Props) {
  const { products, addSale } = useStore();
  const { checkProductStock } = useWhatsAppAlerts();
  const availableProducts = products.filter((p) => p.stock > 0);

  const [step, setStep] = useState<Step>("form");
  const [productId, setProductId] = useState(preselectedProductId ?? "");
  const [quantity, setQuantity] = useState("1");
  const [salePrice, setSalePrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [date, setDate] = useState(getCurrentDate());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [waSent, setWaSent] = useState(false);
  const [confirmedSale, setConfirmedSale] = useState<{
    productName: string; total: number; profit: number; productId: string;
  } | null>(null);

  const selectedProduct = products.find((p) => p.id === productId);
  const qty     = Math.max(0, parseInt(quantity) || 0);
  const price   = parseFloat(salePrice) || selectedProduct?.salePrice || 0;
  const totalRevenue = qty * price;
  const totalCost    = qty * (selectedProduct?.costPrice ?? 0);
  const profit       = totalRevenue - totalCost;
  const margin       = totalRevenue > 0 ? Math.round((profit / totalRevenue) * 100) : 0;
  const stockAfter   = (selectedProduct?.stock ?? 0) - qty;

  function handleProductChange(id: string) {
    setProductId(id);
    const p = products.find((p) => p.id === id);
    if (p) setSalePrice(String(p.salePrice));
    setQuantity("1");
    setError("");
  }

  function validateAndAdvance() {
    if (!productId)       { setError("Seleccioná un producto"); return; }
    if (!selectedProduct) { setError("Producto no encontrado"); return; }
    if (qty <= 0)         { setError("La cantidad debe ser mayor a 0"); return; }
    if (qty > selectedProduct.stock) {
      setError(`Stock insuficiente. Disponible: ${selectedProduct.stock} u.`);
      return;
    }
    if (price <= 0) { setError("El precio debe ser mayor a 0"); return; }
    setError("");
    setStep("confirm");
  }

  async function handleConfirm() {
    setSaving(true);
    const result = await addSale({ productId, quantity: qty, salePrice: price, paymentMethod, date });
    setSaving(false);

    if (result.success && result.sale) {
      const sale = result.sale;
      setConfirmedSale({
        productName: sale.productName,
        total: sale.totalRevenue,
        profit: sale.profit,
        productId: sale.productId,
      });
      toast.success(`Venta registrada — ${sale.productName}`);
      setStep("success");

      // ── WhatsApp notifications (fire & forget, non-blocking) ──
      notifyNuevaVenta({
        productName: sale.productName,
        quantity: sale.quantity,
        total: sale.totalRevenue,
        profit: sale.profit,
        paymentMethod: PAYMENT_LABEL[sale.paymentMethod] ?? sale.paymentMethod,
      }).then((msg) => {
        if (msg?.status === "sent") setWaSent(true);
      });

      // Check if this sale dropped the product into a critical/low stock level
      checkProductStock(sale.productId);
    } else {
      setError(result.error ?? "Error al registrar la venta");
      setStep("form");
    }
  }

  function handleNewSale() {
    setStep("form");
    setProductId("");
    setQuantity("1");
    setSalePrice("");
    setError("");
    setWaSent(false);
    setConfirmedSale(null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
      onClick={step === "success" ? onClose : undefined}
    >
      <div
        className="w-full max-w-lg bg-card rounded-t-2xl shadow-2xl"
        style={{ maxHeight: "92dvh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-card flex items-center justify-between px-5 pt-5 pb-4 border-b border-border z-10">
          <div className="flex items-center gap-2">
            <ShoppingCart size={18} className="text-primary" />
            <h2 className="text-lg font-semibold">
              {step === "form" ? "Registrar Venta"
                : step === "confirm" ? "Confirmar venta"
                : "¡Venta registrada!"}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* ── FORM ── */}
        {step === "form" && (
          <div className="p-5 space-y-4 pb-8">
            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Producto *</label>
              <select
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Seleccionar producto...</option>
                {availableProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {p.stock} u. disponibles</option>
                ))}
                {products.filter((p) => p.stock === 0).map((p) => (
                  <option key={p.id} value={p.id} disabled>{p.name} — AGOTADO</option>
                ))}
              </select>
              {selectedProduct && (
                <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-3">
                  <span>Stock: <span className={cn("font-medium", selectedProduct.stock <= selectedProduct.minStock ? "text-red-400" : "text-foreground")}>{selectedProduct.stock} u.</span></span>
                  <span>Sugerido: <span className="font-medium text-primary">{formatCurrency(selectedProduct.salePrice)}</span></span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Cantidad *</label>
                <input
                  type="number" min="1" max={selectedProduct?.stock} value={quantity}
                  onChange={(e) => { setQuantity(e.target.value); setError(""); }}
                  className={cn("w-full bg-secondary border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary",
                    qty > (selectedProduct?.stock ?? 0) ? "border-red-500" : "border-border"
                  )}
                />
                {selectedProduct && qty > 0 && (
                  <p className={cn("text-xs mt-1", stockAfter < 0 ? "text-red-400" : stockAfter === 0 ? "text-amber-400" : "text-muted-foreground")}>
                    Quedan {Math.max(0, stockAfter)} u.{stockAfter === 0 ? " — AGOTADO" : ""}
                  </p>
                )}
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Precio unitario ($) *</label>
                <input
                  type="number" min="0" value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder={selectedProduct ? String(selectedProduct.salePrice) : "0"}
                  className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {selectedProduct && qty > 0 && price > 0 && (
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2.5 text-center">
                  <p className="text-xs text-muted-foreground">Total</p>
                  <p className="text-sm font-bold text-emerald-400">{formatCurrency(totalRevenue)}</p>
                </div>
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2.5 text-center">
                  <p className="text-xs text-muted-foreground">Costo</p>
                  <p className="text-sm font-bold text-blue-400">{formatCurrency(totalCost)}</p>
                </div>
                <div className={cn("rounded-xl px-3 py-2.5 text-center border",
                  profit >= 0 ? "bg-primary/10 border-primary/20" : "bg-red-500/10 border-red-500/20"
                )}>
                  <p className="text-xs text-muted-foreground">Utilidad</p>
                  <p className={cn("text-sm font-bold", profit >= 0 ? "text-primary" : "text-red-400")}>{formatCurrency(profit)}</p>
                </div>
              </div>
            )}

            <div>
              <label className="text-xs text-muted-foreground font-medium mb-2 block">Método de pago</label>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((pm) => (
                  <button key={pm.value} type="button" onClick={() => setPaymentMethod(pm.value)}
                    className={cn("flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-medium transition-all",
                      paymentMethod === pm.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary/50 text-muted-foreground"
                    )}>
                    <span className="text-base">{pm.icon}</span>{pm.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Fecha</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2.5">
                <AlertCircle size={15} className="flex-shrink-0" />{error}
              </div>
            )}

            <button type="button" onClick={validateAndAdvance}
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm transition-all active:scale-95">
              Continuar
            </button>
          </div>
        )}

        {/* ── CONFIRM ── */}
        {step === "confirm" && selectedProduct && (
          <div className="p-5 space-y-4 pb-8">
            <div className="bg-secondary rounded-2xl p-4 space-y-3">
              <Row label="Producto"       value={selectedProduct.name} />
              <Row label="Cantidad"       value={`${qty} u.`} />
              <Row label="Precio unitario" value={formatCurrency(price)} />
              <div className="border-t border-border pt-3 space-y-2">
                <Row label="Total venta" value={formatCurrency(totalRevenue)} bold highlight="emerald" />
                <Row label="Costo total"  value={formatCurrency(totalCost)} />
                <Row label="Utilidad"     value={`${formatCurrency(profit)} (${margin}%)`} bold highlight={profit >= 0 ? "primary" : "red"} />
              </div>
              <div className="border-t border-border pt-3">
                <Row label="Método de pago" value={PAYMENT_LABEL[paymentMethod]} />
                <Row label="Stock restante" value={`${stockAfter} u.${stockAfter === 0 ? " — quedará AGOTADO" : ""}`}
                  highlight={stockAfter === 0 ? "amber" : undefined} />
              </div>
            </div>
            <button onClick={handleConfirm} disabled={saving}
              className="w-full py-4 rounded-2xl bg-primary text-primary-foreground text-base font-bold transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-primary/20">
              {saving ? "Guardando..." : "✓ Confirmar venta"}
            </button>
            <button onClick={() => setStep("form")}
              className="w-full py-2.5 text-sm text-muted-foreground font-medium transition-all active:scale-95">
              ← Volver a editar
            </button>
          </div>
        )}

        {/* ── SUCCESS ── */}
        {step === "success" && confirmedSale && (
          <div className="p-5 pb-8 flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mt-2">
              <CheckCircle2 size={32} className="text-emerald-400" />
            </div>
            <div>
              <p className="text-lg font-bold">¡Venta registrada!</p>
              <p className="text-muted-foreground text-sm mt-1">{confirmedSale.productName}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4">
                <p className="text-xs text-muted-foreground mb-1">Total cobrado</p>
                <p className="text-xl font-bold text-emerald-400">{formatCurrency(confirmedSale.total)}</p>
              </div>
              <div className="bg-primary/10 border border-primary/20 rounded-2xl p-4">
                <p className="text-xs text-muted-foreground mb-1">Utilidad</p>
                <p className="text-xl font-bold text-primary">{formatCurrency(confirmedSale.profit)}</p>
              </div>
            </div>

            {/* WA notification status */}
            {waSent ? (
              <div className="w-full flex items-center gap-2 px-3 py-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                <MessageSquare size={13} className="text-emerald-400 flex-shrink-0" />
                <p className="text-xs text-emerald-400">Notificación WhatsApp enviada</p>
              </div>
            ) : (
              <div className="w-full flex items-center gap-2 px-3 py-2.5 bg-secondary border border-border rounded-xl opacity-60">
                <MessageSquare size={13} className="text-muted-foreground flex-shrink-0" />
                <p className="text-xs text-muted-foreground">WhatsApp: credenciales pendientes</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 w-full pt-1">
              <button onClick={handleNewSale}
                className="py-3 rounded-xl bg-secondary border border-border text-sm font-semibold">
                Nueva venta
              </button>
              <button onClick={onClose}
                className="py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold">
                Cerrar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, bold, highlight }: {
  label: string; value: string; bold?: boolean;
  highlight?: "emerald" | "primary" | "red" | "amber";
}) {
  const colors: Record<string, string> = {
    emerald: "text-emerald-400", primary: "text-primary",
    red: "text-red-400", amber: "text-amber-400",
  };
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-sm", bold ? "font-bold" : "font-medium", highlight ? colors[highlight] : "text-foreground")}>{value}</p>
    </div>
  );
}
