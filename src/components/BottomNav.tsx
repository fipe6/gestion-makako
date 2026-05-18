import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { Home, ShoppingCart, Package, CalendarDays, Brain } from "lucide-react";
import { useStore } from "@/lib/store";
import { getStockAlert, getStockDaysRemaining } from "@/lib/types";
import { useMemo } from "react";

const NAV_ITEMS = [
  { path: "/",          icon: Home,          label: "Inicio"     },
  { path: "/sales",     icon: ShoppingCart,  label: "Ventas"     },
  { path: "/products",  icon: Package,       label: "Inventario" },
  { path: "/tasks",     icon: CalendarDays,  label: "Tareas"     },
  { path: "/asistente", icon: Brain,         label: "IA"         },
];

export default function BottomNav() {
  const [location] = useLocation();
  const { products, movements } = useStore();

  const lowStockCount = useMemo(() => {
    return products.filter((p) => {
      const days = getStockDaysRemaining(p, movements);
      const alert = getStockAlert(days);
      return alert === "rojo" || alert === "amarillo";
    }).length;
  }, [products, movements]);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur-xl border-t border-border/50 bottom-nav">
      <div className="flex items-center h-[62px]">
        {NAV_ITEMS.map(({ path, icon: Icon, label }) => {
          const active = path === "/"
            ? location === "/" || location === "/resumen" || location === "/dashboard"
            : location.startsWith(path);

          const isInventario = path === "/products";
          const badge = isInventario ? lowStockCount : 0;

          return (
            <a
              key={path}
              href={path}
              className="relative flex-1 flex flex-col items-center justify-center gap-[3px] h-full"
            >
              {/* Active background — CSS only */}
              <div className={cn(
                "absolute inset-1 rounded-xl transition-all duration-200",
                active ? "bg-primary/12 opacity-100" : "opacity-0"
              )} />

              <div className="relative z-10">
                <Icon
                  size={21}
                  strokeWidth={active ? 2.2 : 1.6}
                  className={cn(
                    "transition-colors duration-150",
                    active ? "text-primary" : "text-muted-foreground"
                  )}
                />
                {badge > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-[15px] h-[15px] rounded-full bg-amber-500 text-white text-[8px] font-bold flex items-center justify-center px-0.5">
                    {badge > 9 ? "9+" : badge}
                  </span>
                )}
                {path === "/asistente" && !active && (
                  <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-primary rounded-full" />
                )}
              </div>

              <span className={cn(
                "text-[9px] font-semibold z-10 tracking-wide transition-colors duration-150",
                active ? "text-primary" : "text-muted-foreground/70"
              )}>
                {label}
              </span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
