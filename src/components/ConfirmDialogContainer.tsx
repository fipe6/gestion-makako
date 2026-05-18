import { useState, useEffect } from "react";
import { subscribeConfirm, resolveConfirm } from "@/lib/confirmDialog";
import type { ConfirmOptions } from "@/lib/confirmDialog";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Trash2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type State = (ConfirmOptions & { resolve: (c: boolean) => void }) | null;

const VARIANT_CONFIG = {
  danger: {
    icon: <Trash2 size={20} className="text-red-400" />,
    bg: "bg-red-500/10",
    border: "border-red-500/20",
    btn: "bg-red-500 hover:bg-red-400 text-white",
  },
  warning: {
    icon: <AlertTriangle size={20} className="text-amber-400" />,
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
    btn: "bg-amber-500 hover:bg-amber-400 text-white",
  },
  default: {
    icon: <Info size={20} className="text-blue-400" />,
    bg: "bg-blue-500/10",
    border: "border-blue-500/20",
    btn: "bg-primary hover:bg-primary/90 text-primary-foreground",
  },
};

export default function ConfirmDialogContainer() {
  const [state, setState] = useState<State>(null);

  useEffect(() => subscribeConfirm((s) => setState(s as State)), []);

  const variant = state?.variant ?? "danger";
  const cfg = VARIANT_CONFIG[variant];

  return (
    <AnimatePresence>
      {state && (
        <motion.div
          key="confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm px-5"
          onClick={() => resolveConfirm(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1,    y: 0  }}
            exit={{    opacity: 0, scale: 0.92, y: 8  }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="w-full max-w-sm bg-card border border-border rounded-3xl p-6 shadow-2xl shadow-black/40"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Icon */}
            <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center mb-4", cfg.bg, `border ${cfg.border}`)}>
              {cfg.icon}
            </div>

            {/* Text */}
            <h3 className="text-base font-bold tracking-tight mb-1">
              {state.title ?? (variant === "danger" ? "¿Eliminar?" : "Confirmar acción")}
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{state.message}</p>

            {/* Actions */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => resolveConfirm(false)}
                className="flex-1 py-3 rounded-xl bg-secondary border border-border text-sm font-semibold text-muted-foreground active:scale-[0.98] transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={() => resolveConfirm(true)}
                className={cn("flex-1 py-3 rounded-xl text-sm font-bold active:scale-[0.98] transition-all", cfg.btn)}
              >
                {state.confirmLabel ?? (variant === "danger" ? "Eliminar" : "Confirmar")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
