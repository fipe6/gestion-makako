// ─── Brain Engine — Makako OS ────────────────────────────────
// Cerebro que analiza ventas vs meta y decide redistribución de tiempo

import type { Sale, Goal } from "./types";

export interface BrainStatus {
  // Datos del mes
  monthlyGoal: number;          // Meta mensual total
  currentSales: number;         // Ventas acumuladas del mes
  daysInMonth: number;          // Días totales del mes
  dayOfMonth: number;           // Día actual (1-31)
  monthProgress: number;        // % del mes transcurrido (0-1)
  
  // Análisis
  expectedSales: number;        // Ventas esperadas a esta altura del mes
  salesProgress: number;        // % de avance en ventas (0-1)
  deficit: number;              // Diferencia entre esperado y real
  isBehind: boolean;            // ¿Vas atrasado?
  severityLevel: "ok" | "warning" | "critical";
  
  // Redistribución de tiempo
  needsRedistribution: boolean; // ¿Hay que mover bloques?
  hoursToAddVentas: number;     // Horas a sumar de ventas
  hoursToReduceProveedores: number; // Horas a quitar de proveedores
  
  // Recomendación
  action: string;
  reasoning: string;
}

export interface BrainConfig {
  monthlyGoalAmount: number;    // Meta en pesos
  warningThreshold: number;     // % mínimo aceptable (ej: 0.7 = 70%)
  criticalThreshold: number;    // % crítico (ej: 0.5 = 50%)
  
  // Bloques de tiempo (horas por día)
  defaultVentasHours: number;
  defaultProveedoresHours: number;
  maxVentasHours: number;       // Máximo de horas diarias de ventas
  minProveedoresHours: number;  // Mínimo de horas de proveedores
}

const DEFAULT_CONFIG: BrainConfig = {
  monthlyGoalAmount: 2_000_000,
  warningThreshold: 0.7,
  criticalThreshold: 0.5,
  defaultVentasHours: 2,
  defaultProveedoresHours: 3,
  maxVentasHours: 6,
  minProveedoresHours: 1,
};

/**
 * Analiza el estado actual de ventas vs meta y decide si hay que
 * redistribuir tiempo en el calendario.
 */
export function analyzeBrainStatus(
  sales: Sale[],
  goals: Goal[],
  config: Partial<BrainConfig> = {}
): BrainStatus {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  
  // ── 1. Datos del mes actual ──────────────────────────────────
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthProgress = dayOfMonth / daysInMonth;
  
  // ── 2. Meta mensual ───────────────────────────────────────────
  // Buscar meta de ventas del mes actual, o usar config
  const monthStart = new Date(year, month, 1).toISOString().split("T")[0];
  const monthEnd = new Date(year, month + 1, 0).toISOString().split("T")[0];
  
  const salesGoal = goals.find(
    (g) =>
      g.category === "ventas" &&
      g.deadline &&
      g.deadline >= monthStart &&
      g.deadline <= monthEnd
  );
  
  const monthlyGoal = salesGoal?.targetValue ?? cfg.monthlyGoalAmount;
  
  // ── 3. Ventas del mes ─────────────────────────────────────────
  const currentSales = sales
    .filter((s) => {
      const saleDate = new Date(s.date + "T12:00:00");
      return saleDate.getMonth() === month && saleDate.getFullYear() === year;
    })
    .reduce((sum, s) => sum + s.totalRevenue, 0);
  
  // ── 4. Análisis ───────────────────────────────────────────────
  const expectedSales = monthlyGoal * monthProgress;
  const salesProgress = monthlyGoal > 0 ? currentSales / monthlyGoal : 0;
  const deficit = expectedSales - currentSales;
  const performanceRatio = expectedSales > 0 ? currentSales / expectedSales : 1;
  
  const isBehind = performanceRatio < cfg.warningThreshold;
  const severityLevel: BrainStatus["severityLevel"] =
    performanceRatio < cfg.criticalThreshold
      ? "critical"
      : performanceRatio < cfg.warningThreshold
      ? "warning"
      : "ok";
  
  // ── 5. Redistribución de tiempo ───────────────────────────────
  let needsRedistribution = false;
  let hoursToAddVentas = 0;
  let hoursToReduceProveedores = 0;
  
  if (severityLevel === "critical") {
    // Crítico: máximo boost de ventas
    const deficit_pct = 1 - performanceRatio; // ej: si estás al 40%, déficit = 60%
    hoursToAddVentas = Math.min(
      cfg.maxVentasHours - cfg.defaultVentasHours,
      Math.ceil(deficit_pct * 4) // Escala: cada 25% de déficit = +1 hora
    );
    hoursToReduceProveedores = Math.min(
      cfg.defaultProveedoresHours - cfg.minProveedoresHours,
      hoursToAddVentas
    );
    needsRedistribution = hoursToAddVentas > 0;
  } else if (severityLevel === "warning") {
    // Advertencia: boost moderado
    hoursToAddVentas = 1;
    hoursToReduceProveedores = 1;
    needsRedistribution = true;
  }
  
  // ── 6. Recomendación ──────────────────────────────────────────
  let action = "";
  let reasoning = "";
  
  if (severityLevel === "ok") {
    action = "Mantener ritmo actual";
    reasoning = `Ventas al ${Math.round(salesProgress * 100)}% de la meta. Todo en orden.`;
  } else if (severityLevel === "warning") {
    action = `Agregar ${hoursToAddVentas}h diarias de ventas`;
    reasoning = `Ventas al ${Math.round(performanceRatio * 100)}% del ritmo esperado. Déficit: $${Math.round(deficit).toLocaleString()}. Se recomienda intensificar ventas.`;
  } else {
    action = `URGENTE: Agregar ${hoursToAddVentas}h diarias de ventas`;
    reasoning = `Ventas al ${Math.round(performanceRatio * 100)}% del ritmo esperado. Déficit crítico: $${Math.round(deficit).toLocaleString()}. Requiere acción inmediata.`;
  }
  
  return {
    monthlyGoal,
    currentSales,
    daysInMonth,
    dayOfMonth,
    monthProgress,
    expectedSales,
    salesProgress,
    deficit,
    isBehind,
    severityLevel,
    needsRedistribution,
    hoursToAddVentas,
    hoursToReduceProveedores,
    action,
    reasoning,
  };
}

/**
 * Genera un objeto JSON limpio para enviar a Make.com
 */
export function exportBrainStatusForMake(status: BrainStatus) {
  return {
    // Métricas
    meta_mensual: status.monthlyGoal,
    ventas_actuales: status.currentSales,
    ventas_esperadas: status.expectedSales,
    deficit: status.deficit,
    progreso_ventas_pct: Math.round(status.salesProgress * 100),
    progreso_mes_pct: Math.round(status.monthProgress * 100),
    
    // Estado
    va_atrasado: status.isBehind,
    nivel_severidad: status.severityLevel,
    requiere_redistribucion: status.needsRedistribution,
    
    // Acción
    horas_agregar_ventas: status.hoursToAddVentas,
    horas_reducir_proveedores: status.hoursToReduceProveedores,
    accion_recomendada: status.action,
    razonamiento: status.reasoning,
    
    // Metadata
    timestamp: new Date().toISOString(),
    dia_del_mes: status.dayOfMonth,
    dias_totales_mes: status.daysInMonth,
  };
}
