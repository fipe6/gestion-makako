export type IntegrationStatus = "active" | "connected" | "pending" | "coming" | "error";

export type IntegrationCategory =
  | "datos" | "ecommerce" | "marketing" | "pagos" | "comunicacion" | "logistica";

export interface IntegrationProvider {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: IntegrationCategory;
  status: IntegrationStatus;
  version?: string;
  docs?: string;
  features?: string[];
  requiredSecrets?: string[];
}

export interface SyncJob {
  id: string;
  providerId: string;
  type: "products" | "sales" | "inventory" | "clients" | "full";
  status: "pending" | "running" | "completed" | "error";
  startedAt: string;
  completedAt?: string;
  recordsProcessed?: number;
  error?: string;
}

export const INTEGRATION_PROVIDERS: IntegrationProvider[] = [
  {
    id: "supabase",
    name: "Supabase",
    description: "Base de datos en la nube. Sincronización en tiempo real.",
    icon: "🗄️",
    category: "datos",
    status: "active",
    features: ["Sync en tiempo real", "Backup automático", "Multi-dispositivo"],
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    description: "Sincronización de tareas y eventos operativos.",
    icon: "📅",
    category: "comunicacion",
    status: "connected",
    features: ["Sync de tareas", "Alertas a calendario", "Recordatorios"],
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    description: "Notificaciones automáticas de stock y alertas operativas.",
    icon: "💬",
    category: "comunicacion",
    status: "pending",
    requiredSecrets: ["VITE_WA_ACCESS_TOKEN", "VITE_WA_PHONE_NUMBER_ID"],
    features: ["Alertas de stock", "Notificaciones de ventas", "Reportes automáticos"],
  },
  {
    id: "shopify",
    name: "Shopify",
    description: "Sincronización de productos, órdenes e inventario desde tu tienda online.",
    icon: "🛍️",
    category: "ecommerce",
    status: "coming",
    features: ["Sync de productos", "Órdenes automáticas", "Control de inventario"],
  },
  {
    id: "mercadolibre",
    name: "Mercado Libre",
    description: "Gestión de publicaciones, órdenes y mensajes desde Makako.",
    icon: "🛒",
    category: "ecommerce",
    status: "coming",
    features: ["Publicaciones", "Órdenes en tiempo real", "Mensajería"],
  },
  {
    id: "instagram",
    name: "Instagram / Meta",
    description: "Métricas de contenido, reach y engagement de tu cuenta.",
    icon: "📸",
    category: "marketing",
    status: "coming",
    features: ["Métricas de contenido", "Análisis de audiencia", "Tracking de campañas"],
  },
  {
    id: "meta-ads",
    name: "Meta Ads",
    description: "Performance de campañas publicitarias y ROAS en tiempo real.",
    icon: "📣",
    category: "marketing",
    status: "coming",
    features: ["ROAS", "CPM / CPA", "Optimización de presupuesto"],
  },
  {
    id: "google-sheets",
    name: "Google Sheets",
    description: "Exportación automática de ventas, stock e inventario a planillas.",
    icon: "📊",
    category: "datos",
    status: "coming",
    features: ["Exportación diaria", "Informes automáticos", "Planillas compartidas"],
  },
  {
    id: "mercadopago",
    name: "Mercado Pago",
    description: "Conciliación automática de pagos y comisiones.",
    icon: "💳",
    category: "pagos",
    status: "coming",
    features: ["Conciliación", "Comisiones", "Historial de cobros"],
  },
];

export const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  datos:        "Datos & Base de datos",
  ecommerce:    "E-commerce",
  marketing:    "Marketing & Ads",
  pagos:        "Pagos",
  comunicacion: "Comunicación",
  logistica:    "Logística",
};
