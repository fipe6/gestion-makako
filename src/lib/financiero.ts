import type { Sale, Product } from "./types";
import type { Expense } from "./expenseStore";
import { format, startOfMonth, endOfMonth, subMonths, parseISO, isWithinInterval } from "date-fns";
import { es } from "date-fns/locale";

export interface MonthlyPnL {
  month: string;
  monthLabel: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  operatingExpenses: number;
  netProfit: number;
  grossMargin: number;
  netMargin: number;
}

export interface ProductMargin {
  productId: string;
  productName: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  margin: number;
  units: number;
  share: number;
}

export interface ExpenseBreakdown {
  category: string;
  label: string;
  amount: number;
  count: number;
  share: number;
}

export function getMonthlyPnL(
  sales: Sale[],
  expenses: Expense[],
  months = 6
): MonthlyPnL[] {
  const result: MonthlyPnL[] = [];
  const now = new Date();

  for (let i = months - 1; i >= 0; i--) {
    const date = subMonths(now, i);
    const start = startOfMonth(date);
    const end = endOfMonth(date);
    const monthKey = format(date, "yyyy-MM");
    const monthLabel = format(date, "MMM yyyy", { locale: es });

    const monthSales = sales.filter((s) => s.date?.startsWith(monthKey));
    const monthExpenses = expenses.filter((e) => e.date?.startsWith(monthKey));

    const revenue = monthSales.reduce((s, x) => s + (x.totalRevenue ?? 0), 0);
    const cogs = monthSales.reduce((s, x) => s + (x.totalCost ?? 0), 0);
    const grossProfit = revenue - cogs;
    const operatingExpenses = monthExpenses.reduce((s, x) => s + x.amount, 0);
    const netProfit = grossProfit - operatingExpenses;
    const grossMargin = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
    const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;

    result.push({
      month: monthKey,
      monthLabel,
      revenue,
      cogs,
      grossProfit,
      operatingExpenses,
      netProfit,
      grossMargin,
      netMargin,
    });
  }

  return result;
}

export function getCurrentMonthPnL(sales: Sale[], expenses: Expense[]): MonthlyPnL {
  return getMonthlyPnL(sales, expenses, 1)[0];
}

export function getProductMargins(products: Product[], sales: Sale[]): ProductMargin[] {
  const totalRevenue = sales.reduce((s, x) => s + (x.totalRevenue ?? 0), 0);
  const byProduct = new Map<string, { name: string; revenue: number; cogs: number; units: number }>();

  for (const sale of sales) {
    const existing = byProduct.get(sale.productId) ?? { name: sale.productName, revenue: 0, cogs: 0, units: 0 };
    existing.revenue += sale.totalRevenue ?? 0;
    existing.cogs += sale.totalCost ?? 0;
    existing.units += sale.quantity;
    byProduct.set(sale.productId, existing);
  }

  const margins: ProductMargin[] = Array.from(byProduct.entries()).map(([productId, data]) => {
    const grossProfit = data.revenue - data.cogs;
    const margin = data.revenue > 0 ? (grossProfit / data.revenue) * 100 : 0;
    const share = totalRevenue > 0 ? (data.revenue / totalRevenue) * 100 : 0;
    return { productId, productName: data.name, revenue: data.revenue, cogs: data.cogs, grossProfit, margin, units: data.units, share };
  });

  return margins.sort((a, b) => b.revenue - a.revenue);
}

export function getExpenseBreakdown(expenses: Expense[]): ExpenseBreakdown[] {
  const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
    alquiler: "Alquiler / Local", servicios: "Servicios", marketing: "Marketing / Ads",
    logistica: "Logística", personal: "Personal / Sueldos", impuestos: "Impuestos", otros: "Otros",
  };
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byCategory = new Map<string, { amount: number; count: number }>();

  for (const exp of expenses) {
    const existing = byCategory.get(exp.category) ?? { amount: 0, count: 0 };
    existing.amount += exp.amount;
    existing.count += 1;
    byCategory.set(exp.category, existing);
  }

  return Array.from(byCategory.entries())
    .map(([category, data]) => ({
      category,
      label: EXPENSE_CATEGORY_LABELS[category] ?? category,
      amount: data.amount,
      count: data.count,
      share: total > 0 ? (data.amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function getMonthGrowth(pnl: MonthlyPnL[]): { revenue: number; profit: number } {
  if (pnl.length < 2) return { revenue: 0, profit: 0 };
  const current = pnl[pnl.length - 1];
  const previous = pnl[pnl.length - 2];
  const revenue = previous.revenue > 0 ? ((current.revenue - previous.revenue) / previous.revenue) * 100 : 0;
  const profit = previous.netProfit !== 0 ? ((current.netProfit - previous.netProfit) / Math.abs(previous.netProfit)) * 100 : 0;
  return { revenue, profit };
}

export function getQuarterlyProjection(pnl: MonthlyPnL[]): number {
  const recent = pnl.slice(-3);
  if (recent.length === 0) return 0;
  const avgMonthly = recent.reduce((s, x) => s + x.revenue, 0) / recent.length;
  return avgMonthly * 3;
}

export function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1_000)}K`;
  if (n < 0 && Math.abs(n) >= 1_000) return `-$${Math.round(Math.abs(n) / 1_000)}K`;
  return `$${Math.round(n).toLocaleString("es-AR")}`;
}
