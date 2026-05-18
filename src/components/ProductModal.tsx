import { useState, useRef } from "react";
import { X, Loader2, ChevronDown, ChevronUp, ImagePlus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn, calcMargin, PRODUCT_CATEGORIES } from "@/lib/utils";
import type { Product } from "@/lib/types";
import { toast } from "@/lib/toast";

interface Props {
  onClose: () => void;
  product?: Product;
}

type FormData = {
  name: string;
  category: string;
  brand: string;
  costPrice: string;
  salePrice: string;
  stock: string;
  minStock: string;
  imageUrl: string;
};

// Compress image to base64 — max 500px, quality 0.72
// Keeps file size small enough for localStorage (< 80KB typical)
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const MAX = 500;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const w = Math.round(img.width  * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width  = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = e.target!.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function ProductModal({ onClose, product }: Props) {
  const { addProduct, updateProduct } = useStore();

  const [form, setForm] = useState<FormData>({
    name:      product?.name          ?? "",
    category:  product?.category      ?? "",
    brand:     product?.brand         ?? "",
    costPrice: product ? String(product.costPrice) : "",
    salePrice: product ? String(product.salePrice) : "",
    stock:     product ? String(product.stock)     : "0",
    minStock:  product ? String(product.minStock)  : "5",
    imageUrl:  product?.imageUrl      ?? "",
  });

  const [showMore, setShowMore]       = useState(!!product);
  const [saving, setSaving]           = useState(false);
  const [uploading, setUploading]     = useState(false);
  const [error, setError]             = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const cost   = parseFloat(form.costPrice) || 0;
  const sale   = parseFloat(form.salePrice) || 0;
  const margin = calcMargin(cost, sale);

  function set(field: keyof FormData, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    if (error) setError("");
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    setUploading(true);
    try {
      const dataUrl = await compressImage(file);
      set("imageUrl", dataUrl);
    } catch {
      toast.error("No se pudo procesar la imagen");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { setError("El nombre es obligatorio"); return; }
    setSaving(true);
    try {
      const data = {
        name:             form.name.trim(),
        category:         form.category || "Sin categoría",
        brand:            form.brand.trim(),
        flavor:           product?.flavor           ?? "",
        description:      product?.description      ?? "",
        costPrice:        parseFloat(form.costPrice) || 0,
        salePrice:        parseFloat(form.salePrice) || 0,
        stock:            parseInt(form.stock)       || 0,
        minStock:         parseInt(form.minStock)    || 5,
        supplier:         product?.supplier          ?? "",
        supplierLeadTime: product?.supplierLeadTime  ?? 7,
        imageUrl:         form.imageUrl || undefined,
      };
      if (product) {
        await updateProduct(product.id, data);
        toast.success(`${data.name} actualizado`);
      } else {
        await addProduct(data);
        toast.success(`${data.name} agregado`);
      }
      onClose();
    } catch {
      toast.error("Error al guardar");
      setSaving(false);
    }
  }

  const inputCls = "w-full bg-secondary border border-border rounded-xl px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-card rounded-t-3xl shadow-2xl"
        style={{ maxHeight: "92dvh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-2 pb-4">
          <h2 className="text-base font-semibold">
            {product ? "Editar producto" : "Nuevo producto"}
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 pb-10 space-y-4">

          {/* ── Nombre (obligatorio) ──────────────────────────── */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">
              Nombre <span className="text-primary">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Ej: Creatina Grizzly 300g"
              autoFocus
              className={inputCls}
            />
          </div>

          {/* ── Categoría ─────────────────────────────────────── */}
          <div>
            <label className="text-xs text-muted-foreground font-medium mb-1.5 block">
              Categoría
            </label>
            <select
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              className={inputCls}
            >
              <option value="">Sin categoría</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* ── Más opciones (colapsables) ────────────────────── */}
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full py-1"
          >
            {showMore ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {showMore ? "Menos opciones" : "Agregar precio, stock, marca y foto"}
          </button>

          {showMore && (
            <div className="space-y-4">

              {/* Marca */}
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Marca</label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => set("brand", e.target.value)}
                  placeholder="Ej: Grizzly Bear"
                  className={inputCls}
                />
              </div>

              {/* Precios */}
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Precios</label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input
                      type="number" min="0" inputMode="decimal"
                      value={form.costPrice}
                      onChange={(e) => set("costPrice", e.target.value)}
                      placeholder="0"
                      className={cn(inputCls, "pl-7")}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">costo</span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input
                      type="number" min="0" inputMode="decimal"
                      value={form.salePrice}
                      onChange={(e) => set("salePrice", e.target.value)}
                      placeholder="0"
                      className={cn(inputCls, "pl-7")}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">venta</span>
                  </div>
                </div>
                {(cost > 0 || sale > 0) && (
                  <div className={cn(
                    "mt-2.5 flex items-center justify-between px-4 py-2 rounded-xl border text-sm",
                    margin >= 40 ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                      : margin >= 20 ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                      : "bg-red-500/10 border-red-500/20 text-red-400"
                  )}>
                    <span className="text-xs text-muted-foreground">Margen</span>
                    <span className="font-bold text-base">{margin}%</span>
                  </div>
                )}
              </div>

              {/* Stock */}
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Stock</label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <input
                      type="number" min="0" inputMode="numeric"
                      value={form.stock}
                      onChange={(e) => set("stock", e.target.value)}
                      className={inputCls}
                    />
                    <p className="text-[10px] text-muted-foreground mt-1 ml-1">Actual (u.)</p>
                  </div>
                  <div>
                    <input
                      type="number" min="0" inputMode="numeric"
                      value={form.minStock}
                      onChange={(e) => set("minStock", e.target.value)}
                      className={inputCls}
                    />
                    <p className="text-[10px] text-muted-foreground mt-1 ml-1">Mínimo (u.)</p>
                  </div>
                </div>
              </div>

              {/* ── Foto del producto ──────────────────────────── */}
              <div>
                <label className="text-xs text-muted-foreground font-medium mb-2 block">
                  Foto del producto
                </label>

                {form.imageUrl ? (
                  /* Preview con botón para quitar */
                  <div className="relative w-full h-40 rounded-2xl overflow-hidden bg-secondary">
                    <img
                      src={form.imageUrl}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => set("imageUrl", "")}
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center active:scale-95 transition-all"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ) : (
                  /* Botón de upload — single input, no capture (mobile-safe) */
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="w-full h-24 rounded-2xl border-2 border-dashed border-border bg-secondary flex flex-col items-center justify-center gap-2 text-muted-foreground active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    {uploading ? (
                      <>
                        <Loader2 size={20} className="animate-spin text-primary" />
                        <span className="text-xs">Procesando...</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus size={22} strokeWidth={1.5} />
                        <span className="text-xs font-medium">Agregar foto</span>
                        <span className="text-[10px] opacity-60">Cámara o galería</span>
                      </>
                    )}
                  </button>
                )}

                {/* Input oculto — accept="image/*" sin capture → picker nativo del SO */}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

            </div>
          )}

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          {/* Guardar */}
          <button
            type="submit"
            disabled={saving || uploading}
            className="w-full py-4 rounded-2xl bg-primary text-primary-foreground font-semibold text-sm active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2 transition-all mt-2"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving ? "Guardando..." : product ? "Guardar cambios" : "Guardar producto"}
          </button>
        </form>
      </div>
    </div>
  );
}
