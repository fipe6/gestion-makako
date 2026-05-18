// ─────────────────────────────────────────────────────────────────────────────
// useWhatsAppAlerts — automatic alert engine for Makako OS
// Monitors state changes and fires WA notifications when conditions are met.
// Uses a dedup registry so each alert fires at most once per day per entity.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback } from "react";
import { useStore } from "@/lib/store";
import { computeGoalProgress } from "@/lib/types";
import {
  loadWAConfig,
  notifyStockBajo,
  notifyStockCritico,
  notifyMetaSemanalBaja,
  notifyMetaAtrasada,
  notifyTareaCritica,
  hasAlreadySent,
} from "@/lib/whatsapp";

export function useWhatsAppAlerts() {
  const { products, sales, goals, tasks } = useStore();

  // Run a full scan of all alert conditions.
  // Each check is idempotent (dedup key) so safe to call multiple times.
  const checkAllAlerts = useCallback(async () => {
    const cfg = loadWAConfig();
    if (!cfg.enabled) return;

    const results: string[] = [];

    // ── 1. Stock alerts ─────────────────────────────────────────
    for (const p of products) {
      if (p.stock === 0) {
        const key = `stock_critico:${p.id}:${today()}`;
        if (!hasAlreadySent(key) && cfg.notify.stockCritico) {
          const r = await notifyStockCritico(p.name, p.stock, p.minStock);
          if (r?.status === "sent") results.push(`📦 ${p.name} agotado`);
        }
      } else if (p.stock <= p.minStock) {
        const key = `stock_bajo:${p.id}:${today()}`;
        if (!hasAlreadySent(key) && cfg.notify.stockBajo) {
          const r = await notifyStockBajo(p.name, p.stock, p.minStock, key);
          if (r?.status === "sent") results.push(`⚠️ ${p.name} bajo`);
        }
      }
    }

    // ── 2. Meta semanal baja ────────────────────────────────────
    if (cfg.notify.metasSemanalBaja) {
      const key = `meta_semanal_baja:${today()}`;
      if (!hasAlreadySent(key)) {
        const weekSales = getWeekSales(sales);
        const weekTotal = weekSales.reduce((s, v) => s + v.totalRevenue, 0);
        // Derive weekly target from best month / 4 (simple heuristic)
        const allMonthTotals = getMonthlyTotals(sales);
        const bestMonth = Math.max(...allMonthTotals, 0);
        const weekTarget = bestMonth > 0 ? bestMonth / 4 : 0;
        if (weekTarget > 0 && weekTotal < weekTarget) {
          const drop = Math.round(((weekTarget - weekTotal) / weekTarget) * 100);
          if (drop >= cfg.thresholds.salesDropPercent) {
            const r = await notifyMetaSemanalBaja(weekTotal, weekTarget, drop);
            if (r?.status === "sent") results.push("📉 Meta semanal baja");
          }
        }
      }
    }

    // ── 3. Metas atrasadas ──────────────────────────────────────
    if (cfg.notify.metasAtrasadas) {
      for (const goal of goals) {
        if (goal.status === "atrasada" || goal.status === "critica") {
          const key = `meta_atrasada:${goal.id}:${today()}`;
          if (!hasAlreadySent(key)) {
            const pct = computeGoalProgress(goal);
            const r = await notifyMetaAtrasada(goal.title, pct, goal.deadline ?? "—", goal.id);
            if (r?.status === "sent") results.push(`🎯 ${goal.title}`);
          }
        }
      }
    }

    // ── 4. Tareas críticas pendientes ───────────────────────────
    if (cfg.notify.tareasCriticas) {
      const criticalToday = tasks.filter(
        (t) =>
          (t.priority === "critica" || t.priority === "urgente") &&
          t.status === "pendiente" &&
          t.date === today()
      );
      for (const task of criticalToday) {
        const key = `tarea_critica:${task.id}:${today()}`;
        if (!hasAlreadySent(key)) {
          const r = await notifyTareaCritica(task.title, task.date, task.id);
          if (r?.status === "sent") results.push(`✅ ${task.title}`);
        }
      }
    }

    return results;
  }, [products, sales, goals, tasks]);

  // Quick single-product stock check (call after each sale)
  const checkProductStock = useCallback(async (productId: string) => {
    const cfg = loadWAConfig();
    if (!cfg.enabled) return;
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    if (product.stock === 0 && cfg.notify.stockCritico) {
      await notifyStockCritico(product.name, 0, product.minStock);
    } else if (product.stock <= product.minStock && product.stock > 0 && cfg.notify.stockBajo) {
      const key = `stock_bajo:${productId}:${today()}`;
      await notifyStockBajo(product.name, product.stock, product.minStock, key);
    }
  }, [products]);

  return { checkAllAlerts, checkProductStock };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function today(): string {
  return new Date().toISOString().split("T")[0];
}

function getWeekSales(sales: { date: string; totalRevenue: number }[]) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);
  const cutoffStr = cutoff.toISOString().split("T")[0];
  return sales.filter((s) => s.date >= cutoffStr);
}

function getMonthlyTotals(sales: { date: string; totalRevenue: number }[]): number[] {
  const map = new Map<string, number>();
  for (const s of sales) {
    const key = s.date.slice(0, 7);
    map.set(key, (map.get(key) ?? 0) + s.totalRevenue);
  }
  return [...map.values()];
}
