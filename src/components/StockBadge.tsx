import { cn } from "@/lib/utils";
import type { StockAlert } from "@/lib/types";

interface StockBadgeProps {
  alert: StockAlert;
  days: number | null;
  className?: string;
}

const BADGE_STYLES: Record<StockAlert, string> = {
  rojo: "bg-red-500/15 text-red-400 border border-red-500/30",
  amarillo: "bg-amber-500/15 text-amber-400 border border-amber-500/30",
  verde: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
};

const DOT_STYLES: Record<StockAlert, string> = {
  rojo: "bg-red-400",
  amarillo: "bg-amber-400",
  verde: "bg-emerald-400",
};

export default function StockBadge({ alert, days, className }: StockBadgeProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium", BADGE_STYLES[alert], className)}>
      <span className={cn("w-1.5 h-1.5 rounded-full", DOT_STYLES[alert], alert === "rojo" && "animate-pulse")} />
      {days !== null ? `${days}d` : "Sin datos"}
    </span>
  );
}
