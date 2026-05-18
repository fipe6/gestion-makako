const LS_KEY = "makako-clients-v1";

export type ClientTag = "vip" | "frecuente" | "mayorista" | "nuevo" | "inactivo" | "influencer";

export interface Client {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  instagram?: string;
  isVip: boolean;
  tags: ClientTag[];
  notes: string;
  totalSpent: number;
  purchaseCount: number;
  lastPurchaseDate?: string;
  firstContactDate: string;
  createdAt: string;
  updatedAt: string;
}

export const CLIENT_TAG_LABELS: Record<ClientTag, string> = {
  vip:        "⭐ VIP",
  frecuente:  "🔄 Frecuente",
  mayorista:  "📦 Mayorista",
  nuevo:      "🆕 Nuevo",
  inactivo:   "😴 Inactivo",
  influencer: "📱 Influencer",
};

export const CLIENT_TAG_COLORS: Record<ClientTag, string> = {
  vip:        "text-amber-400 bg-amber-500/10 border-amber-500/20",
  frecuente:  "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  mayorista:  "text-blue-400 bg-blue-500/10 border-blue-500/20",
  nuevo:      "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
  inactivo:   "text-slate-400 bg-slate-500/10 border-slate-500/20",
  influencer: "text-purple-400 bg-purple-500/10 border-purple-500/20",
};

function load(): Client[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); }
  catch { return []; }
}

function save(list: Client[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(list));
}

export function getClients(): Client[] {
  return load();
}

export function getClientById(id: string): Client | undefined {
  return load().find((c) => c.id === id);
}

export function searchClients(query: string): Client[] {
  const q = query.toLowerCase();
  return load().filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.phone ?? "").includes(q) ||
      (c.instagram ?? "").toLowerCase().includes(q)
  );
}

export function addClient(data: Omit<Client, "id" | "createdAt" | "updatedAt">): Client {
  const now = new Date().toISOString();
  const client: Client = { ...data, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
  save([client, ...load()]);
  return client;
}

export function updateClient(id: string, data: Partial<Omit<Client, "id" | "createdAt">>): void {
  save(
    load().map((c) =>
      c.id === id ? { ...c, ...data, updatedAt: new Date().toISOString() } : c
    )
  );
}

export function deleteClient(id: string): void {
  save(load().filter((c) => c.id !== id));
}

export function getVipClients(): Client[] {
  return load().filter((c) => c.isVip);
}

export function getClientStats(clients: Client[]) {
  if (clients.length === 0) return { total: 0, vip: 0, avgTicket: 0, totalRevenue: 0 };
  const vip = clients.filter((c) => c.isVip).length;
  const totalRevenue = clients.reduce((s, c) => s + c.totalSpent, 0);
  const totalPurchases = clients.reduce((s, c) => s + c.purchaseCount, 0);
  const avgTicket = totalPurchases > 0 ? totalRevenue / totalPurchases : 0;
  return { total: clients.length, vip, avgTicket, totalRevenue };
}
