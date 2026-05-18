import { useState, useMemo, useEffect } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  getClients, addClient, updateClient, deleteClient, getClientStats,
  CLIENT_TAG_LABELS, CLIENT_TAG_COLORS,
  type Client, type ClientTag,
} from "@/lib/clientStore";
import { fmt } from "@/lib/financiero";
import { Users, Star, Phone, Instagram, Search, Plus, Trash2, ChevronRight, TrendingUp, ShoppingCart, DollarSign } from "lucide-react";

const ALL_TAGS: ClientTag[] = ["vip", "frecuente", "mayorista", "nuevo", "inactivo", "influencer"];

type FilterTag = "todos" | ClientTag;

export default function Clientes() {
  usePageTracking("clientes", "Clientes");
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTag>("todos");
  const [selected, setSelected] = useState<Client | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  useEffect(() => { setClients(getClients()); }, []);

  function refresh() { setClients(getClients()); }

  const filtered = useMemo(() => {
    let list = clients;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((c) =>
        c.name.toLowerCase().includes(q) || (c.phone ?? "").includes(q) || (c.instagram ?? "").toLowerCase().includes(q)
      );
    }
    if (filter !== "todos") {
      list = filter === "vip"
        ? list.filter((c) => c.isVip)
        : list.filter((c) => c.tags.includes(filter));
    }
    return list;
  }, [clients, search, filter]);

  const stats = useMemo(() => getClientStats(clients), [clients]);

  function handleToggleVip(id: string, current: boolean) {
    updateClient(id, { isVip: !current, tags: current ? clients.find((c) => c.id === id)?.tags.filter((t) => t !== "vip") ?? [] : [...(clients.find((c) => c.id === id)?.tags ?? []), "vip" as ClientTag] });
    refresh();
    if (selected?.id === id) setSelected((s) => s ? { ...s, isVip: !s.isVip } : s);
  }

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Este cliente y su historial serán eliminados permanentemente.", variant: "danger" });
    if (!ok) return;
    deleteClient(id);
    refresh();
    if (selected?.id === id) setSelected(null);
    toast.success("Cliente eliminado");
  }

  function handleAddClient(data: Omit<Client, "id" | "createdAt" | "updatedAt">) {
    addClient(data);
    refresh();
    setShowAdd(false);
  }

  const FILTER_OPTIONS: { id: FilterTag; label: string }[] = [
    { id: "todos",    label: "Todos" },
    { id: "vip",      label: "⭐ VIP" },
    { id: "frecuente",label: "🔄 Frecuente" },
    { id: "mayorista",label: "📦 Mayorista" },
  ];

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Clientes</h1>
            <p className="text-xs text-muted-foreground mt-0.5">CRM · Historial · VIP</p>
          </div>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-xl text-xs font-semibold">
            <Plus size={13} /> Agregar
          </button>
        </div>

        {/* Stats strip */}
        <div className="grid grid-cols-4 gap-2 mt-4">
          {[
            { label: "Total", value: stats.total, color: "text-foreground" },
            { label: "VIP", value: stats.vip, color: "text-amber-400" },
            { label: "Ticket avg", value: fmt(stats.avgTicket), color: "text-blue-400" },
            { label: "Registrado", value: fmt(stats.totalRevenue), color: "text-emerald-400" },
          ].map((s) => (
            <div key={s.label} className="bg-card border border-border rounded-xl px-2 py-2.5 text-center">
              <p className={cn("text-sm font-bold", s.color)}>{s.value}</p>
              <p className="text-[9px] text-muted-foreground mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="px-4 mb-3">
        <div className="flex items-center gap-2 bg-secondary border border-border rounded-xl px-3 py-2.5">
          <Search size={14} className="text-muted-foreground flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por nombre, teléfono o Instagram..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm placeholder:text-muted-foreground/50 outline-none"
          />
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1.5 px-4 mb-4 overflow-x-auto no-scrollbar">
        {FILTER_OPTIONS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={cn("flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
              filter === f.id ? "bg-primary text-primary-foreground border-primary" : "bg-secondary border-border text-muted-foreground")}>
            {f.label}
          </button>
        ))}
      </div>

      {/* Client list */}
      <div className="px-4 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <span className="text-4xl mb-3">👥</span>
            <p className="text-sm font-semibold">{search ? "Sin resultados" : "Sin clientes aún"}</p>
            <p className="text-xs text-muted-foreground mt-1">{search ? "Probá otra búsqueda" : "Agregá tu primer cliente para empezar a trackear"}</p>
          </div>
        ) : (
          filtered.map((client) => (
            <button key={client.id} onClick={() => setSelected(client)}
              className="w-full flex items-center gap-3 bg-card border border-border rounded-xl px-3 py-3 text-left hover:border-primary/20 transition-all">
              <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 text-lg font-bold",
                client.isVip ? "bg-amber-500/10 border border-amber-500/20" : "bg-secondary border border-border")}>
                {client.isVip ? "⭐" : client.name[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold truncate">{client.name}</p>
                  {client.isVip && <span className="text-[9px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-md">VIP</span>}
                </div>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  {client.tags.slice(0, 2).map((tag) => (
                    <span key={tag} className={cn("text-[9px] font-medium px-1.5 py-0.5 rounded-md border", CLIENT_TAG_COLORS[tag])}>
                      {CLIENT_TAG_LABELS[tag]}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                {client.totalSpent > 0 && <p className="text-xs font-bold text-emerald-400">{fmt(client.totalSpent)}</p>}
                {client.purchaseCount > 0 && <p className="text-[10px] text-muted-foreground">{client.purchaseCount} compras</p>}
              </div>
              <ChevronRight size={13} className="text-muted-foreground flex-shrink-0" />
            </button>
          ))
        )}
      </div>

      {/* Client detail modal */}
      {selected && (
        <ClientDetailModal
          client={selected}
          onClose={() => setSelected(null)}
          onToggleVip={handleToggleVip}
          onDelete={handleDelete}
          onUpdate={(data) => { updateClient(selected.id, data); refresh(); setSelected((s) => s ? { ...s, ...data } : s); }}
        />
      )}

      {showAdd && <AddClientModal onSave={handleAddClient} onClose={() => setShowAdd(false)} />}
    </div>
  );
}

// ── Client Detail Modal ───────────────────────────────────────

function ClientDetailModal({ client, onClose, onToggleVip, onDelete, onUpdate }: {
  client: Client;
  onClose: () => void;
  onToggleVip: (id: string, current: boolean) => void;
  onDelete: (id: string) => void;
  onUpdate: (data: Partial<Client>) => void;
}) {
  const [editNotes, setEditNotes] = useState(client.notes);
  const [editSpent, setEditSpent] = useState(String(client.totalSpent));
  const [editCount, setEditCount] = useState(String(client.purchaseCount));

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end justify-center" onClick={onClose}>
      <div className="bg-card border-t border-border w-full max-w-lg rounded-t-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center text-2xl font-bold",
              client.isVip ? "bg-amber-500/10 border border-amber-500/20" : "bg-secondary border border-border")}>
              {client.isVip ? "⭐" : client.name[0].toUpperCase()}
            </div>
            <div>
              <h2 className="text-base font-bold">{client.name}</h2>
              <p className="text-xs text-muted-foreground">Desde {new Date(client.firstContactDate).toLocaleDateString("es-AR")}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground text-lg">✕</button>
        </div>

        {/* Contact info */}
        <div className="grid grid-cols-2 gap-2">
          {client.phone && (
            <a href={`tel:${client.phone}`} className="flex items-center gap-2 bg-secondary border border-border rounded-xl px-3 py-2">
              <Phone size={13} className="text-muted-foreground" />
              <span className="text-xs">{client.phone}</span>
            </a>
          )}
          {client.instagram && (
            <a href={`https://instagram.com/${client.instagram.replace("@", "")}`} target="_blank" rel="noreferrer"
              className="flex items-center gap-2 bg-secondary border border-border rounded-xl px-3 py-2">
              <Instagram size={13} className="text-purple-400" />
              <span className="text-xs">{client.instagram}</span>
            </a>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-secondary border border-border rounded-xl px-3 py-2.5 text-center">
            <input type="number" value={editSpent}
              onChange={(e) => setEditSpent(e.target.value)}
              onBlur={() => onUpdate({ totalSpent: parseFloat(editSpent) || 0 })}
              className="text-lg font-bold text-emerald-400 bg-transparent w-full text-center outline-none" />
            <p className="text-[9px] text-muted-foreground">Total gastado</p>
          </div>
          <div className="bg-secondary border border-border rounded-xl px-3 py-2.5 text-center">
            <input type="number" value={editCount}
              onChange={(e) => setEditCount(e.target.value)}
              onBlur={() => onUpdate({ purchaseCount: parseInt(editCount) || 0 })}
              className="text-lg font-bold text-blue-400 bg-transparent w-full text-center outline-none" />
            <p className="text-[9px] text-muted-foreground">Compras</p>
          </div>
          <div className="bg-secondary border border-border rounded-xl px-3 py-2.5 text-center">
            <p className="text-lg font-bold text-foreground">{fmt(client.purchaseCount > 0 ? client.totalSpent / client.purchaseCount : 0)}</p>
            <p className="text-[9px] text-muted-foreground">Ticket avg</p>
          </div>
        </div>

        {/* Tags */}
        <div>
          <p className="text-xs text-muted-foreground mb-2">Etiquetas</p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_TAGS.map((tag) => {
              const active = client.tags.includes(tag);
              return (
                <button key={tag} onClick={() => onUpdate({
                  tags: active ? client.tags.filter((t) => t !== tag) : [...client.tags, tag],
                  isVip: tag === "vip" ? !active : client.isVip,
                })}
                  className={cn("px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    active ? CLIENT_TAG_COLORS[tag] : "bg-secondary border-border text-muted-foreground")}>
                  {CLIENT_TAG_LABELS[tag]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes */}
        <div>
          <p className="text-xs text-muted-foreground mb-2">Notas / Historial de compras</p>
          <textarea
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            onBlur={() => onUpdate({ notes: editNotes })}
            placeholder="Ej: Compra Proteína Grizzly 5kg todos los meses. Interesada en creatinas..."
            rows={4}
            className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-xs resize-none outline-none focus:border-primary/40"
          />
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-2">
          <button onClick={() => onToggleVip(client.id, client.isVip)}
            className={cn("flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all",
              client.isVip ? "bg-amber-500/10 border-amber-500/20 text-amber-400" : "bg-secondary border-border text-muted-foreground")}>
            {client.isVip ? "⭐ Es VIP" : "Marcar VIP"}
          </button>
          <button onClick={() => onDelete(client.id)}
            className="px-4 py-2.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl transition-all">
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Add Client Modal ──────────────────────────────────────────

function AddClientModal({ onSave, onClose }: {
  onSave: (data: Omit<Client, "id" | "createdAt" | "updatedAt">) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: "", phone: "", email: "", instagram: "", isVip: false, tags: [] as ClientTag[],
    notes: "", totalSpent: 0, purchaseCount: 0,
    firstContactDate: new Date().toISOString().split("T")[0],
    lastPurchaseDate: undefined as string | undefined,
  });

  function toggleTag(tag: ClientTag) {
    setForm((f) => ({
      ...f,
      tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
      isVip: tag === "vip" ? !f.isVip : f.isVip,
    }));
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end justify-center">
      <div className="bg-card border-t border-border w-full max-w-lg rounded-t-3xl p-5 space-y-3 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-base font-bold">Nuevo cliente</h2>
          <button onClick={onClose} className="text-muted-foreground text-lg">✕</button>
        </div>
        <input type="text" placeholder="Nombre *" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <input type="tel" placeholder="Teléfono" value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
          <input type="text" placeholder="@instagram" value={form.instagram}
            onChange={(e) => setForm({ ...form, instagram: e.target.value })}
            className="bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" placeholder="Total gastado $" value={form.totalSpent || ""}
            onChange={(e) => setForm({ ...form, totalSpent: parseFloat(e.target.value) || 0 })}
            className="bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
          <input type="number" placeholder="N° de compras" value={form.purchaseCount || ""}
            onChange={(e) => setForm({ ...form, purchaseCount: parseInt(e.target.value) || 0 })}
            className="bg-secondary border border-border rounded-xl px-4 py-3 text-sm" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-2">Etiquetas</p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_TAGS.map((tag) => (
              <button key={tag} onClick={() => toggleTag(tag)}
                className={cn("px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-all",
                  form.tags.includes(tag) ? CLIENT_TAG_COLORS[tag] : "bg-secondary border-border text-muted-foreground")}>
                {CLIENT_TAG_LABELS[tag]}
              </button>
            ))}
          </div>
        </div>
        <textarea placeholder="Notas opcionales" value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          rows={3} className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-sm resize-none" />
        <button onClick={() => form.name && onSave(form)} disabled={!form.name}
          className="w-full py-3 bg-primary text-primary-foreground rounded-xl text-sm font-semibold disabled:opacity-50">
          Agregar cliente
        </button>
      </div>
    </div>
  );
}
