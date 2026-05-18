import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { MovementType, TransitStatus } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCurrencyCompact(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${(amount / 1_000).toFixed(0)}K`;
  return `$${amount.toFixed(0)}`;
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function getCurrentDate(): string {
  return new Date().toISOString().split("T")[0];
}

export function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function formatDateLong(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" });
}

export function calcMargin(costPrice: number, salePrice: number): number {
  if (salePrice <= 0) return 0;
  return Math.round(((salePrice - costPrice) / salePrice) * 100);
}

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  entrada: "Entrada",
  salida: "Salida",
  venta: "Venta",
  merma: "Merma / Pérdida",
};

export const MOVEMENT_COLORS: Record<MovementType, string> = {
  entrada: "text-emerald-400",
  venta: "text-emerald-400",
  salida: "text-amber-400",
  merma: "text-red-400",
};

export const MOVEMENT_ICONS: Record<MovementType, string> = {
  entrada: "↑",
  venta: "↑",
  salida: "↓",
  merma: "✕",
};

export const MOVEMENT_BG: Record<MovementType, string> = {
  entrada: "bg-emerald-500/10 border-emerald-500/20",
  venta: "bg-emerald-500/10 border-emerald-500/20",
  salida: "bg-amber-500/10 border-amber-500/20",
  merma: "bg-red-500/10 border-red-500/20",
};

export const TRANSIT_LABELS: Record<TransitStatus, string> = {
  en_camino: "En camino",
  recibido: "Recibido",
  cancelado: "Cancelado",
};

export const TRANSIT_COLORS: Record<TransitStatus, string> = {
  en_camino: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  recibido: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  cancelado: "text-slate-400 bg-slate-500/10 border-slate-500/20",
};

export const PRODUCT_CATEGORIES = [
  "Proteínas",
  "Creatina",
  "Pre-Workout",
  "Aminoácidos",
  "Vitaminas",
  "Quemadores",
  "Hidratación",
  "Snacks",
  "Otro",
];
