import { useState, useMemo } from "react";
import { usePageTracking } from "@/lib/usePageTracking";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { confirmDialog } from "@/lib/confirmDialog";
import {
  getPlaybookItems, createPlaybookItem, updatePlaybookItem,
  deletePlaybookItem, togglePin,
  PLAYBOOK_CATEGORY_LABELS, PLAYBOOK_CATEGORY_ICONS, PLAYBOOK_CATEGORY_COLORS,
  type PlaybookItem, type PlaybookCategory,
} from "@/lib/playbook";
import {
  BookOpen, Plus, Pin, Pencil, Trash2, X, Check,
  Search, ChevronDown, ChevronRight, Star,
} from "lucide-react";

type FilterCat = "todas" | PlaybookCategory;

const CATEGORIES = Object.keys(PLAYBOOK_CATEGORY_LABELS) as PlaybookCategory[];

export default function Playbook() {
  usePageTracking("playbook", "Playbook");
  const [items, setItems] = useState<PlaybookItem[]>(() => getPlaybookItems());
  const [filterCat, setFilterCat] = useState<FilterCat>("todas");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  // Form state
  const [formTitle, setFormTitle] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formCategory, setFormCategory] = useState<PlaybookCategory>("sop");
  const [formTags, setFormTags] = useState("");

  function refresh() { setItems(getPlaybookItems()); }

  const filtered = useMemo(() =>
    items
      .filter((i) => filterCat === "todas" || i.category === filterCat)
      .filter((i) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return i.title.toLowerCase().includes(q) || i.content.toLowerCase().includes(q) || i.tags.some((t) => t.includes(q));
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }),
  [items, filterCat, search]);

  // Counts per category
  const counts = useMemo(() => {
    const c: Partial<Record<PlaybookCategory, number>> = {};
    items.forEach((i) => { c[i.category] = (c[i.category] ?? 0) + 1; });
    return c;
  }, [items]);

  function openNew() {
    setFormTitle(""); setFormContent(""); setFormCategory("sop"); setFormTags("");
    setEditingId(null); setShowNew(true); setExpandedId(null);
  }

  function openEdit(item: PlaybookItem) {
    setFormTitle(item.title);
    setFormContent(item.content);
    setFormCategory(item.category);
    setFormTags(item.tags.join(", "));
    setEditingId(item.id);
    setShowNew(true);
    setExpandedId(null);
  }

  function closeForm() { setShowNew(false); setEditingId(null); }

  function saveForm() {
    if (!formTitle.trim()) return;
    const tags = formTags.split(",").map((t) => t.trim()).filter(Boolean);
    if (editingId) {
      updatePlaybookItem(editingId, { title: formTitle.trim(), content: formContent, category: formCategory, tags });
    } else {
      createPlaybookItem({ title: formTitle.trim(), content: formContent, category: formCategory, tags, pinned: false });
    }
    refresh();
    closeForm();
  }

  function handlePin(id: string) { togglePin(id); refresh(); }

  async function handleDelete(id: string) {
    const ok = await confirmDialog({ message: "Este procedimiento será eliminado del playbook.", variant: "danger" });
    if (!ok) return;
    deletePlaybookItem(id);
    refresh();
    if (expandedId === id) setExpandedId(null);
    toast.success("Procedimiento eliminado");
  }

  return (
    <div className="page-transition pb-24">
      {/* Header */}
      <div className="px-4 pt-5 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen size={20} className="text-primary" />Playbook
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">Memoria operativa del negocio · {items.length} documentos</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold active:scale-95 transition-all"
        >
          <Plus size={14} />Nuevo
        </button>
      </div>

      {/* Search */}
      <div className="px-4 mb-3">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en el playbook..."
            className="w-full pl-9 pr-4 py-2.5 bg-secondary border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </div>

      {/* Category filter */}
      <div className="px-4 mb-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <CatPill
            label="Todos"
            icon="📚"
            active={filterCat === "todas"}
            count={items.length}
            onClick={() => setFilterCat("todas")}
          />
          {CATEGORIES.map((c) =>
            counts[c] ? (
              <CatPill
                key={c}
                label={PLAYBOOK_CATEGORY_LABELS[c]}
                icon={PLAYBOOK_CATEGORY_ICONS[c]}
                active={filterCat === c}
                count={counts[c] ?? 0}
                onClick={() => setFilterCat(c)}
              />
            ) : null
          )}
        </div>
      </div>

      {/* List */}
      <div className="px-4 space-y-2.5">
        {filtered.length === 0 && (
          <div className="flex flex-col items-center py-16 text-center">
            <BookOpen size={40} className="text-muted-foreground/20 mb-3" />
            <p className="text-sm text-muted-foreground">
              {search ? "Sin resultados para tu búsqueda" : "No hay documentos en esta categoría"}
            </p>
            {!search && (
              <button onClick={openNew} className="mt-3 text-xs text-primary">
                + Crear el primero
              </button>
            )}
          </div>
        )}

        {filtered.map((item) => {
          const isExpanded = expandedId === item.id;
          const catColor = PLAYBOOK_CATEGORY_COLORS[item.category];
          return (
            <div
              key={item.id}
              className={cn(
                "bg-card border rounded-2xl overflow-hidden transition-all",
                item.pinned ? "border-primary/30" : "border-border"
              )}
            >
              {/* Header row */}
              <button
                onClick={() => setExpandedId(isExpanded ? null : item.id)}
                className="w-full flex items-center gap-3 p-4 text-left"
              >
                <span className="text-xl flex-shrink-0">{PLAYBOOK_CATEGORY_ICONS[item.category]}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                    {item.pinned && <Star size={10} className="text-primary fill-primary flex-shrink-0" />}
                    <p className="text-sm font-semibold leading-tight">{item.title}</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full border font-medium", catColor)}>
                      {PLAYBOOK_CATEGORY_LABELS[item.category]}
                    </span>
                    {item.tags.slice(0, 2).map((t) => (
                      <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary border border-border text-muted-foreground">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                {isExpanded
                  ? <ChevronDown size={14} className="text-muted-foreground flex-shrink-0" />
                  : <ChevronRight size={14} className="text-muted-foreground flex-shrink-0" />}
              </button>

              {/* Expanded content */}
              {isExpanded && (
                <div className="border-t border-border/50">
                  {/* Content */}
                  <div className="px-4 py-3">
                    <pre className="text-xs text-muted-foreground whitespace-pre-wrap font-sans leading-relaxed">
                      {item.content || <span className="text-muted-foreground/40">Sin contenido</span>}
                    </pre>
                  </div>
                  {/* Actions */}
                  <div className="flex items-center gap-2 px-4 pb-3 pt-1 border-t border-border/30">
                    <button
                      onClick={() => handlePin(item.id)}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors",
                        item.pinned
                          ? "bg-primary/10 border-primary/20 text-primary"
                          : "bg-secondary border-border text-muted-foreground"
                      )}
                    >
                      <Pin size={10} />{item.pinned ? "Fijado" : "Fijar"}
                    </button>
                    <button
                      onClick={() => openEdit(item)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-secondary border-border text-muted-foreground hover:text-foreground"
                    >
                      <Pencil size={10} />Editar
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="ml-auto flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-red-500/5 border-red-500/20 text-red-400"
                    >
                      <Trash2 size={10} />Eliminar
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Form modal */}
      {showNew && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && closeForm()}
        >
          <div className="w-full max-w-lg bg-card rounded-t-2xl border-t border-x border-border shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
              <h2 className="font-semibold">{editingId ? "Editar documento" : "Nuevo documento"}</h2>
              <button onClick={closeForm} className="text-muted-foreground hover:text-foreground p-1">
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Title */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1.5 block">Título</label>
                <input
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ej: SOP de reposición de stock"
                  className="w-full px-3 py-2.5 bg-secondary border border-input rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {/* Category */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1.5 block">Categoría</label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      onClick={() => setFormCategory(c)}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-all",
                        formCategory === c ? PLAYBOOK_CATEGORY_COLORS[c] : "bg-secondary border-border text-muted-foreground"
                      )}
                    >
                      {PLAYBOOK_CATEGORY_ICONS[c]} {PLAYBOOK_CATEGORY_LABELS[c]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1.5 block">
                  Tags <span className="normal-case font-normal">(separados por coma)</span>
                </label>
                <input
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="ventas, semanal, stock"
                  className="w-full px-3 py-2.5 bg-secondary border border-input rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {/* Content */}
              <div>
                <label className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1.5 block">
                  Contenido <span className="normal-case font-normal">(texto libre, markdown soportado)</span>
                </label>
                <textarea
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder={"Ej:\n# Proceso\n\n1. Paso uno\n2. Paso dos\n\n## Notas\nAgregar notas aquí"}
                  rows={12}
                  className="w-full px-3 py-2.5 bg-secondary border border-input rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring font-mono resize-none"
                />
              </div>

              <button
                onClick={saveForm}
                disabled={!formTitle.trim()}
                className="w-full py-3.5 bg-primary text-primary-foreground rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-all active:scale-[0.98]"
              >
                <Check size={16} />{editingId ? "Guardar cambios" : "Crear documento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CatPill({ label, icon, active, count, onClick }: {
  label: string; icon: string; active: boolean; count: number; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
        active ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-muted-foreground border-border"
      )}
    >
      {icon} {label}
      <span className={cn("text-[9px] px-1 rounded-full", active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-border text-muted-foreground")}>
        {count}
      </span>
    </button>
  );
}
