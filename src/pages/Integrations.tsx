import { usePageTracking } from "@/lib/usePageTracking";
import { useCalendar } from "@/lib/useCalendar";
import { isWhatsAppConfigured } from "@/lib/whatsapp";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isMakeConfigured } from "@/lib/makeWebhook";
import { cn } from "@/lib/utils";
import {
  Calendar, MessageSquare, ShoppingBag, TrendingUp,
  Megaphone, Database, ChevronRight, CheckCircle2,
  Clock, Zap, Lock,
} from "lucide-react";

interface Integration {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  status: "active" | "connected" | "pending" | "coming";
  link?: string;
  detail?: string;
  category: "operaciones" | "ecommerce" | "marketing" | "datos";
}

export default function Integrations() {
  usePageTracking("integrations", "Integraciones");
  const cal = useCalendar();

  const integrations: Integration[] = [
    // ── Activas ──
    {
      id: "supabase",
      name: "Supabase",
      description: "Base de datos en la nube. Sincronización en tiempo real de todos los datos.",
      icon: <Database size={20} className="text-emerald-400" />,
      status: isSupabaseConfigured ? "active" : "pending",
      detail: isSupabaseConfigured ? "Conectado y sincronizando" : "Sin credenciales",
      category: "datos",
    },
    {
      id: "google-calendar",
      name: "Google Calendar",
      description: "Sincronización automática de tareas, alertas críticas y eventos operativos.",
      icon: <Calendar size={20} className="text-blue-400" />,
      status: cal.status === "connected" ? "connected" : "pending",
      link: "/calendar-sync",
      detail: cal.status === "connected" ? cal.session?.userEmail : "Sin conectar",
      category: "operaciones",
    },
    {
      id: "whatsapp",
      name: "WhatsApp Cloud API",
      description: "Alertas automáticas de stock, ventas y metas. Notificaciones operativas en tiempo real.",
      icon: <MessageSquare size={20} className="text-emerald-400" />,
      status: isWhatsAppConfigured ? "active" : "pending",
      link: "/wa-notifs",
      detail: isWhatsAppConfigured ? "Activo" : "Credenciales Meta pendientes",
      category: "operaciones",
    },
    // ── Próximas ──
    {
      id: "shopify",
      name: "Shopify",
      description: "Sync automático de ventas, productos e inventario con tu tienda online.",
      icon: <ShoppingBag size={20} className="text-green-400" />,
      status: "coming",
      category: "ecommerce",
      detail: "Requiere Shopify Partner App",
    },
    {
      id: "mercadolibre",
      name: "Mercado Libre",
      description: "Sincronización de ventas, publicaciones y stock con Mercado Libre.",
      icon: <ShoppingBag size={20} className="text-yellow-400" />,
      status: "coming",
      category: "ecommerce",
      detail: "Requiere API de vendedor ML",
    },
    {
      id: "meta-ads",
      name: "Meta Ads",
      description: "Métricas de campañas Facebook/Instagram directamente en tu dashboard.",
      icon: <Megaphone size={20} className="text-blue-500" />,
      status: "coming",
      category: "marketing",
      detail: "Requiere Meta Business Manager",
    },
    {
      id: "google-analytics",
      name: "Google Analytics",
      description: "Tráfico web y conversiones conectadas a tus métricas de ventas.",
      icon: <TrendingUp size={20} className="text-orange-400" />,
      status: "coming",
      category: "marketing",
      detail: "GA4 — requiere cuenta",
    },
    {
      id: "make",
      name: "Make.com Webhooks",
      description: "Automatizaciones reales: eventos en Google Calendar, alertas y más desde la IA.",
      icon: <Zap size={20} className="text-purple-400" />,
      status: isMakeConfigured() ? "active" : "pending",
      link: "/make-config",
      detail: isMakeConfigured() ? "Webhooks activos" : "Configurar webhooks",
      category: "operaciones",
    },
  ];

  const categories = [
    { id: "operaciones", label: "Operaciones" },
    { id: "datos", label: "Datos" },
    { id: "ecommerce", label: "E-commerce" },
    { id: "marketing", label: "Marketing" },
  ] as const;

  const activeCount = integrations.filter((i) => i.status === "active" || i.status === "connected").length;

  return (
    <div className="page-transition pb-8">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <h1 className="text-xl font-bold tracking-tight">Integraciones</h1>
        <p className="text-xs text-muted-foreground mt-0.5">Conectá Makako OS con tus herramientas de negocio</p>
      </div>

      {/* Summary bar */}
      <div className="px-4 mb-5">
        <div className="bg-card border border-border rounded-2xl px-4 py-3 flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-sm font-semibold text-emerald-400">{activeCount} activas</span>
          </div>
          <div className="w-px h-4 bg-border" />
          <div className="flex items-center gap-2">
            <Clock size={12} className="text-muted-foreground" />
            <span className="text-sm text-muted-foreground">{integrations.filter((i) => i.status === "pending").length} pendientes</span>
          </div>
          <div className="w-px h-4 bg-border" />
          <div className="flex items-center gap-2">
            <Lock size={12} className="text-muted-foreground" />
            <span className="text-sm text-muted-foreground">{integrations.filter((i) => i.status === "coming").length} próximas</span>
          </div>
        </div>
      </div>

      {/* Integration cards by category */}
      {categories.map((cat) => {
        const items = integrations.filter((i) => i.category === cat.id);
        if (!items.length) return null;
        return (
          <div key={cat.id} className="mb-5">
            <h2 className="px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{cat.label}</h2>
            <div className="px-4 space-y-2">
              {items.map((integ) => {
                const card = (
                  <div key={integ.id} className={cn(
                    "flex items-center gap-4 bg-card border rounded-2xl px-4 py-4 transition-all",
                    (integ.status === "active" || integ.status === "connected") && integ.link
                      ? "border-emerald-500/20 hover:border-emerald-500/40 cursor-pointer active:scale-[0.98]"
                      : integ.status === "pending" && integ.link
                      ? "border-amber-500/20 hover:border-amber-500/40 cursor-pointer active:scale-[0.98]"
                      : "border-border opacity-70"
                  )}>
                    <div className={cn(
                      "w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0",
                      integ.status === "active" || integ.status === "connected"
                        ? "bg-emerald-500/10"
                        : integ.status === "pending"
                        ? "bg-amber-500/10"
                        : "bg-secondary"
                    )}>
                      {integ.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-semibold">{integ.name}</p>
                        <StatusBadge status={integ.status} />
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{integ.description}</p>
                      {integ.detail && (
                        <p className={cn("text-xs mt-1 font-medium",
                          integ.status === "active" || integ.status === "connected" ? "text-emerald-400/80" :
                          integ.status === "pending" ? "text-amber-400/80" : "text-muted-foreground/60"
                        )}>
                          {integ.detail}
                        </p>
                      )}
                    </div>
                    {integ.link && (integ.status === "active" || integ.status === "connected" || integ.status === "pending") && (
                      <ChevronRight size={16} className="text-muted-foreground flex-shrink-0" />
                    )}
                  </div>
                );
                if (integ.link && integ.status !== "coming") {
                  return <a key={integ.id} href={integ.link}>{card}</a>;
                }
                return <div key={integ.id}>{card}</div>;
              })}
            </div>
          </div>
        );
      })}

      {/* Roadmap */}
      <div className="mb-5">
        <h2 className="px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">🗺️ Roadmap — Próximamente</h2>
        <div className="px-4 space-y-2">
          {[
            { icon: "🤖", title: "IA avanzada con OpenAI", sub: "Respuestas en lenguaje natural, análisis predictivo", eta: "Q3 2026" },
            { icon: "🛍️", title: "Shopify Sync", sub: "Productos, órdenes e inventario en tiempo real", eta: "Q3 2026" },
            { icon: "🛒", title: "Mercado Libre API", sub: "Publicaciones, ventas y mensajes directos", eta: "Q3 2026" },
            { icon: "📣", title: "Meta Ads Dashboard", sub: "ROAS, CPM, CPA y optimización de presupuesto", eta: "Q4 2026" },
            { icon: "📊", title: "Google Sheets Sync", sub: "Exportación automática diaria de datos", eta: "Q4 2026" },
            { icon: "💳", title: "Mercado Pago Conciliación", sub: "Pagos, comisiones e historial de cobros", eta: "Q4 2026" },
            { icon: "👥", title: "Roles y permisos", sub: "Administrador, ventas, marketing, operaciones", eta: "2027" },
            { icon: "📱", title: "App nativa iOS/Android", sub: "Experiencia nativa con notificaciones push", eta: "2027" },
          ].map((item) => (
            <div key={item.title} className="flex items-center gap-3 bg-card border border-border/60 rounded-xl px-4 py-3 opacity-70">
              <span className="text-xl flex-shrink-0">{item.icon}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold">{item.title}</p>
                <p className="text-[10px] text-muted-foreground">{item.sub}</p>
              </div>
              <span className="text-[9px] font-semibold text-muted-foreground/60 flex-shrink-0 bg-secondary border border-border px-2 py-1 rounded-md">{item.eta}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Architecture note */}
      <div className="px-4 mb-8">
        <div className="bg-primary/5 border border-primary/15 rounded-2xl p-4">
          <p className="text-xs font-semibold text-primary mb-2 flex items-center gap-1.5">
            <Zap size={12} />Arquitectura modular y escalable
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Makako OS está construido para integrar cualquier plataforma. Cada integración es un módulo independiente con variables de entorno propias, sin romper el funcionamiento del sistema.
          </p>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Integration["status"] }) {
  if (status === "active" || status === "connected") {
    return (
      <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold">
        <CheckCircle2 size={9} />{status === "connected" ? "Conectado" : "Activo"}
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
        Pendiente
      </span>
    );
  }
  return (
    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20 font-semibold">
      Próximamente
    </span>
  );
}
