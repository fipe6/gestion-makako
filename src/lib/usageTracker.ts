const KEY = "makako-usage-v1";

export interface UsageEntry {
  module: string;
  label: string;
  visits: number;
  lastVisit: string;
  totalMinutes: number;
}

export interface UsageStore {
  entries: UsageEntry[];
  firstUsed: string;
  totalSessions: number;
}

function loadStore(): UsageStore {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {
      entries: [],
      firstUsed: new Date().toISOString(),
      totalSessions: 0,
    };
  } catch {
    return { entries: [], firstUsed: new Date().toISOString(), totalSessions: 0 };
  }
}

function save(store: UsageStore): void {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function trackVisit(module: string, label: string): () => void {
  const store = loadStore();
  const now = new Date().toISOString();
  const existing = store.entries.find((e) => e.module === module);
  if (existing) {
    existing.visits += 1;
    existing.lastVisit = now;
  } else {
    store.entries.push({ module, label, visits: 1, lastVisit: now, totalMinutes: 0 });
  }
  save(store);

  const start = Date.now();
  return () => {
    const minutes = (Date.now() - start) / 60000;
    const s = loadStore();
    const e = s.entries.find((x) => x.module === module);
    if (e) { e.totalMinutes = Math.round((e.totalMinutes + minutes) * 10) / 10; }
    save(s);
  };
}

export function incrementSession(): void {
  const store = loadStore();
  store.totalSessions += 1;
  save(store);
}

export function getUsageStats(): UsageStore {
  return loadStore();
}

export function getTopModules(n = 5): UsageEntry[] {
  return [...loadStore().entries].sort((a, b) => b.visits - a.visits).slice(0, n);
}

export function resetUsage(): void {
  localStorage.removeItem(KEY);
}
