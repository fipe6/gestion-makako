import type { Product, InventoryMovement, Sale, Goal, Task } from "./types";
import { getExpenses } from "./expenseStore";
import { getClients } from "./clientStore";

export interface BackupData {
  version: string;
  exportedAt: string;
  data: {
    products: Product[];
    movements: InventoryMovement[];
    sales: Sale[];
    goals: Goal[];
    tasks: Task[];
    expenses: ReturnType<typeof getExpenses>;
    clients: ReturnType<typeof getClients>;
  };
}

export function exportBackup(
  products: Product[],
  movements: InventoryMovement[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[]
): void {
  const backup: BackupData = {
    version: "2.0",
    exportedAt: new Date().toISOString(),
    data: {
      products,
      movements,
      sales,
      goals,
      tasks,
      expenses: getExpenses(),
      clients: getClients(),
    },
  };

  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `makako-backup-${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCSV(sales: Sale[]): void {
  const headers = ["Fecha", "Producto", "Cantidad", "Precio", "Costo", "Ganancia", "Método"];
  const rows = sales.map((s) => [
    s.date,
    s.productName,
    s.quantity,
    s.salePrice,
    s.costPrice,
    s.profit,
    s.paymentMethod,
  ]);

  const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `makako-ventas-${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function getBackupSize(
  products: Product[],
  movements: InventoryMovement[],
  sales: Sale[],
  goals: Goal[],
  tasks: Task[]
): string {
  const data = { products, movements, sales, goals, tasks, expenses: getExpenses(), clients: getClients() };
  const bytes = new Blob([JSON.stringify(data)]).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
