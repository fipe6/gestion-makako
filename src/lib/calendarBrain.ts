// ─── Calendar Brain — Makako OS ─────────────────────────────
// Redistribuye bloques de tiempo en Google Calendar basado en análisis del cerebro

import type { BrainStatus } from "./brainEngine";
import {
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from "./googleCalendar";
import type { Task } from "./types";

export interface TimeBlock {
  id: string;
  eventId: string;           // Google Calendar event ID
  title: string;
  category: "ventas" | "proveedores" | "contenido" | "otro";
  date: string;              // YYYY-MM-DD
  startTime: string;         // HH:MM
  duration: number;          // minutes
  isManaged: boolean;        // true si fue creado por Makako OS
}

/**
 * Detecta la categoría de un evento de Calendar según su título
 */
export function detectEventCategory(title: string): TimeBlock["category"] {
  const t = title.toLowerCase();
  if (t.includes("venta") || t.includes("💰") || t.includes("[ventas]"))
    return "ventas";
  if (t.includes("proveedor") || t.includes("🤝") || t.includes("[proveedores]"))
    return "proveedores";
  if (t.includes("contenido") || t.includes("🎬") || t.includes("[contenido]"))
    return "contenido";
  return "otro";
}

/**
 * Parsea eventos de Google Calendar a TimeBlocks
 */
export function parseCalendarEvents(
  events: gapi.client.calendar.Event[]
): TimeBlock[] {
  return events
    .filter((e) => e.id && e.summary && e.start?.dateTime)
    .map((e) => {
      const startDt = new Date(e.start!.dateTime!);
      const endDt = e.end?.dateTime ? new Date(e.end.dateTime) : startDt;
      const duration = Math.round((endDt.getTime() - startDt.getTime()) / 60000);
      
      const isManaged = Boolean(
        e.extendedProperties?.private?.makako_task_id ||
        e.summary?.match(/\[(VENTAS|PROVEEDORES|CONTENIDO)\]/)
      );
      
      return {
        id: e.id!,
        eventId: e.id!,
        title: e.summary!,
        category: detectEventCategory(e.summary!),
        date: startDt.toISOString().split("T")[0],
        startTime: `${String(startDt.getHours()).padStart(2, "0")}:${String(startDt.getMinutes()).padStart(2, "0")}`,
        duration,
        isManaged,
      };
    });
}

/**
 * Crea bloques estándar de ventas y proveedores para los próximos N días
 */
export async function createStandardBlocks(days: number = 7): Promise<{
  created: number;
  errors: string[];
}> {
  const result = { created: 0, errors: [] as string[] };
  const today = new Date();
  
  for (let i = 0; i < days; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    const dateStr = date.toISOString().split("T")[0];
    
    // Bloque de ventas: 10:00-12:00 (2h)
    try {
      const ventasTask: Task = {
        id: `block-ventas-${dateStr}`,
        title: "[VENTAS] Bloque de ventas",
        description: "Bloque automático creado por Makako OS Brain",
        status: "pendiente",
        priority: "importante",
        category: "ventas",
        date: dateStr,
        time: "10:00",
        estimatedMinutes: 120,
        calendarSynced: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await createCalendarEvent(ventasTask);
      result.created++;
    } catch (err) {
      result.errors.push(`Ventas ${dateStr}: ${String(err)}`);
    }
    
    // Bloque de proveedores: 14:00-17:00 (3h)
    try {
      const provTask: Task = {
        id: `block-prov-${dateStr}`,
        title: "[PROVEEDORES] Gestión proveedores",
        description: "Bloque automático creado por Makako OS Brain",
        status: "pendiente",
        priority: "normal",
        category: "proveedores",
        date: dateStr,
        time: "14:00",
        estimatedMinutes: 180,
        calendarSynced: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await createCalendarEvent(provTask);
      result.created++;
    } catch (err) {
      result.errors.push(`Proveedores ${dateStr}: ${String(err)}`);
    }
    
    await new Promise((r) => setTimeout(r, 300)); // Rate limit
  }
  
  return result;
}

/**
 * Redistribuye bloques según el análisis del cerebro
 * 
 * Lógica:
 * - Si hay que agregar horas de ventas: extiende bloques existentes o crea nuevos
 * - Si hay que reducir proveedores: acorta bloques existentes o los elimina
 */
export async function redistributeBlocks(
  brainStatus: BrainStatus,
  existingBlocks: TimeBlock[]
): Promise<{
  modified: number;
  created: number;
  deleted: number;
  errors: string[];
}> {
  const result = { modified: 0, created: 0, deleted: 0, errors: [] as string[] };
  
  if (!brainStatus.needsRedistribution) {
    return result;
  }
  
  const hoursToAdd = brainStatus.hoursToAddVentas;
  const hoursToReduce = brainStatus.hoursToReduceProveedores;
  
  // Filtrar bloques de próximos 7 días
  const today = new Date();
  const next7Days = new Date(today);
  next7Days.setDate(today.getDate() + 7);
  const todayStr = today.toISOString().split("T")[0];
  const next7Str = next7Days.toISOString().split("T")[0];
  
  const relevantBlocks = existingBlocks.filter(
    (b) => b.date >= todayStr && b.date <= next7Str && b.isManaged
  );
  
  const ventasBlocks = relevantBlocks.filter((b) => b.category === "ventas");
  const provBlocks = relevantBlocks.filter((b) => b.category === "proveedores");
  
  // ── 1. Agregar horas de ventas ───────────────────────────────
  const minutesToAdd = hoursToAdd * 60;
  
  for (const block of ventasBlocks) {
    try {
      const newDuration = block.duration + minutesToAdd;
      // Actualizar evento en Calendar
      const task: Task = {
        id: block.id,
        title: block.title,
        description: `Extendido por Brain Engine: +${hoursToAdd}h por déficit de ventas`,
        status: "pendiente",
        priority: "urgente",
        category: "ventas",
        date: block.date,
        time: block.startTime,
        estimatedMinutes: newDuration,
        calendarSynced: true,
        calendarEventId: block.eventId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await updateCalendarEvent(task, block.eventId);
      result.modified++;
    } catch (err) {
      result.errors.push(`Extender ventas ${block.date}: ${String(err)}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  
  // ── 2. Reducir horas de proveedores ──────────────────────────
  const minutesToReduce = hoursToReduce * 60;
  
  for (const block of provBlocks) {
    try {
      const newDuration = Math.max(60, block.duration - minutesToReduce); // Mínimo 1h
      
      if (newDuration < 60) {
        // Eliminar bloque si queda muy corto
        await deleteCalendarEvent(block.eventId, block.id, block.title);
        result.deleted++;
      } else {
        // Acortar bloque
        const task: Task = {
          id: block.id,
          title: block.title,
          description: `Reducido por Brain Engine: -${hoursToReduce}h para priorizar ventas`,
          status: "pendiente",
          priority: "normal",
          category: "proveedores",
          date: block.date,
          time: block.startTime,
          estimatedMinutes: newDuration,
          calendarSynced: true,
          calendarEventId: block.eventId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await updateCalendarEvent(task, block.eventId);
        result.modified++;
      }
    } catch (err) {
      result.errors.push(`Reducir proveedores ${block.date}: ${String(err)}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  
  return result;
}

/**
 * Workflow completo: analiza y redistribuye
 */
export async function runBrainRedistribution(
  brainStatus: BrainStatus
): Promise<string> {
  if (!brainStatus.needsRedistribution) {
    return "No se requiere redistribución — ventas en buen ritmo.";
  }
  
  try {
    // 1. Leer eventos existentes de Calendar (próximos 7 días)
    const now = new Date();
    const timeMin = now.toISOString();
    const timeMax = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    
    const response = await window.gapi.client.calendar.events.list({
      calendarId: "primary",
      timeMin,
      timeMax,
      singleEvents: true,
      orderBy: "startTime",
    });
    
    const events = response.result.items ?? [];
    const blocks = parseCalendarEvents(events);
    
    // 2. Redistribuir
    const result = await redistributeBlocks(brainStatus, blocks);
    
    return `Redistribución completada:
- ${result.modified} bloques modificados
- ${result.created} bloques creados
- ${result.deleted} bloques eliminados
${result.errors.length > 0 ? `\nErrores: ${result.errors.join(", ")}` : ""}`;
  } catch (err) {
    return `Error en redistribución: ${String(err)}`;
  }
}
