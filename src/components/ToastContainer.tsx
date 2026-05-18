import { useState, useEffect } from "react";
import { subscribeToasts } from "@/lib/toast";
import type { ToastItem } from "@/lib/toast";
import { CheckCircle2, XCircle, AlertTriangle, Info } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

const CONFIG: Record<ToastItem["type"], { icon: React.ReactNode; border: string; bg: string }> = {
  success: {
    icon: <CheckCircle2 size={15} className="text-emerald-400 flex-shrink-0" />,
    border: "border-emerald-500/25",
    bg:     "bg-emerald-500/8",
  },
  error: {
    icon: <XCircle size={15} className="text-red-400 flex-shrink-0" />,
    border: "border-red-500/25",
    bg:     "bg-red-500/8",
  },
  warning: {
    icon: <AlertTriangle size={15} className="text-amber-400 flex-shrink-0" />,
    border: "border-amber-500/25",
    bg:     "bg-amber-500/8",
  },
  info: {
    icon: <Info size={15} className="text-blue-400 flex-shrink-0" />,
    border: "border-blue-500/25",
    bg:     "bg-blue-500/8",
  },
};

export default function ToastContainer() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => subscribeToasts(setToasts), []);

  return (
    <div className="fixed top-4 left-4 right-4 z-[200] flex flex-col gap-2 pointer-events-none">
      <AnimatePresence mode="sync">
        {toasts.map((t) => {
          const { icon, border, bg } = CONFIG[t.type];
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0,   scale: 1    }}
              exit={{    opacity: 0, scale: 0.94, y: -8 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className={`flex items-center gap-2.5 ${bg} border ${border} rounded-2xl px-4 py-3 shadow-xl shadow-black/25 pointer-events-auto`}
            >
              {icon}
              <span className="text-sm font-medium leading-tight">{t.message}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
