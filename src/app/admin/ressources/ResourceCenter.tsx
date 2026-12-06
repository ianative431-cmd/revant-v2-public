"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { ExternalLink, FolderTree, Plus, Search, ShieldCheck, Settings, Trash2, Database, MessageCircle, ChartNoAxesCombined, ReceiptText } from "lucide-react";
import { DEFAULT_RESOURCES, RESOURCE_CATEGORIES, safeResourceUrl, parseResources } from "./resources.mjs";

type Resource = { id: string; name: string; category: string; description: string; url: string };
const EMPTY = { name: "", category: "Infrastructure", description: "", url: "" };
const EVENT = "revant-resource-center-change";
type Health = { id: string; level: "ok" | "warning" | "error" | "unknown"; message: string; scope: string; elapsedMs: number };
const HEALTH_LABELS = { ok: "Contrôle positif", warning: "Dégradé", error: "Incident détecté", unknown: "Non vérifié" };
const HEALTH_COLORS = { ok: "bg-emerald-500", warning: "bg-amber-500", error: "bg-red-500", unknown: "bg-gray-400" };
function HealthIndicator({ check }: { check?: Health }) {
  const level = check?.level ?? "unknown";
  return <div className="space-y-1 text-xs">
    <div className="flex items-center gap-2 font-medium"><span aria-hidden="true" className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${HEALTH_COLORS[level]}`}/>{HEALTH_LABELS[level]}</div>
    <p className="leading-relaxed text-[var(--sa-muted)]">{check ? check.scope + " · " + check.message + " · " + check.elapsedMs + " ms" : "Aucun contrôle disponible pour ce raccourci."}</p>
  </div>;
}
const ICONS = { Infrastructure: Database, Communication: MessageCircle, "Analyse et marketing": ChartNoAxesCombined, Documents: ReceiptText, Autres: FolderTree };

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

export default function ResourceCenter({ userId }: { userId: string }) {
  const storageKey = "revant-super-admin-resources:v1:" + userId;
  const getSnapshot = useCallback(() => {
    try { return window.localStorage.getItem(storageKey); } catch { return null; }
  }, [storageKey]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const resources = useMemo(() => parseResources(raw) as Resource[], [raw]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Toutes");
  const [draft, setDraft] = useState<typeof EMPTY | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [monitoring, setMonitoring] = useState(true);
  const [checks, setChecks] = useState<Health[]>([]);
  const [checkedAt, setCheckedAt] = useState("");
  const [monitorError, setMonitorError] = useState("");
  useEffect(() => {
    if (!monitoring) return;
    let active = true;
    let controller: AbortController | null = null;
    let busy = false;
    async function refresh() {
      if (!active || busy || document.visibilityState === "hidden") return;
      busy = true;
      controller = new AbortController();
      try {
        const response = await fetch("/api/admin/resources-health", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Status unavailable");
        const result = await response.json();
        if (!active) return;
        if (!Array.isArray(result.checks) || typeof result.checkedAt !== "string") throw new Error("Invalid response");
        setChecks(result.checks);
        setCheckedAt(result.checkedAt);
        setMonitorError("");
      } catch {
        if (active) {
          setChecks([]);
          setCheckedAt("");
          setMonitorError("Surveillance indisponible : connexion, session ou serveur à vérifier. Aucune cause attribuée.");
        }
      } finally { busy = false; }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60000);
    function onVisible() { if (document.visibilityState === "visible") void refresh(); }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [monitoring]);
  const filtered = resources.filter(item =>
    (category === "Toutes" || item.category === category) &&
    (item.name + " " + item.description + " " + item.url).toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr"))
  );

  function persist(next: Resource[]) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
      return true;
    } catch {
      setStatus("Enregistrement indisponible dans ce navigateur.");
      return false;
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const url = safeResourceUrl(draft.url);
    if (!url || !draft.name.trim() || (!editing && resources.length >= 100)) {
      setStatus("Renseignez un nom et une URL HTTPS sans paramètres, fragment ni identifiants. Maximum : 100 ressources.");
      return;
    }
    const item = { ...draft, name: draft.name.trim(), description: draft.description.trim(), id: editing ?? crypto.randomUUID(), url };
    if (persist(editing ? resources.map(r => r.id === editing ? item : r) : [...resources, item])) {
      setDraft(null);
      setEditing(null);
      setStatus("Ressource enregistrée sur cet appareil.");
    }
  }

  return <section className="mx-auto max-w-6xl space-y-6">
    <header className="sa-page-heading flex flex-wrap items-center justify-between gap-4">
      <div><h1>Centre de ressources</h1><p>Les outils de Revant, réunis dans un seul espace.</p></div>
      <button type="button" onClick={() => { setEditing(null); setDraft({...EMPTY}); setStatus(""); }} className="sa-primary-button inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm"><Plus size={17}/> Ajouter une ressource</button>
    </header>
    <div className="sa-reference-card flex items-start gap-3 p-4">
      <ShieldCheck size={20} className="mt-0.5 shrink-0"/>
      <div><p className="text-sm font-semibold">Accès réservé au Super Admin</p><p className="mt-1 text-xs leading-relaxed text-[var(--sa-muted)]">Les liens s’ouvrent dans un nouvel onglet. Une session déjà active dans le même navigateur est réutilisée si le service l’autorise. Aucun mot de passe, cookie de connexion ni jeton API n’est collecté. Les personnalisations restent sur cet appareil.</p></div>
    </div>
    <section className="sa-reference-card space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-sm font-semibold">REVANT CORE · Diagnostic des services</h2><p className="text-xs text-[var(--sa-muted)]">Contrôles publics en lecture seule, chaque minute quand cette page est visible. Aucun SMS envoyé.</p></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={monitoring} onChange={e=>setMonitoring(e.target.checked)}/> Surveillance active</label>
      </div>
      <p className="text-xs text-[var(--sa-muted)]">Vert : contrôle positif · Orange : dégradation · Rouge : incident observé · Gris : non vérifié. Un état public positif ne garantit pas le bon fonctionnement du compte Revant.</p>
      <p role="status" className="text-xs">{!monitoring ? "Surveillance désactivée." : monitorError || (checkedAt ? "Dernière vérification : " + new Date(checkedAt).toLocaleString("fr-FR") : "Vérification en attente…")}</p>
    </section>
    <div className="flex flex-wrap items-center gap-3">
      <label className="sa-filter-input flex min-w-[180px] flex-1 items-center gap-2"><Search size={17}/><input className="w-full bg-transparent outline-none" aria-label="Rechercher une ressource" placeholder="Rechercher une ressource…" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <select aria-label="Filtrer par catégorie" className="sa-filter-input" value={category} onChange={e => setCategory(e.target.value)}>{["Toutes", ...RESOURCE_CATEGORIES].map(c => <option key={c}>{c}</option>)}</select>
      <span className="text-xs text-[var(--sa-muted)]">{filtered.length} ressource(s)</span>
    </div>
    {draft && <form onSubmit={save} className="sa-reference-card space-y-4 p-5">
      <h2 className="font-semibold">{editing ? "Modifier la ressource" : "Nouvelle ressource"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Nom<input required maxLength={80} className="sa-filter-input" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <label className="grid gap-1 text-sm">Catégorie<select className="sa-filter-input" value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}>{RESOURCE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
        <label className="grid gap-1 text-sm sm:col-span-2">URL HTTPS<input required type="url" maxLength={2048} placeholder="https://…" className="sa-filter-input" value={draft.url} onChange={e=>setDraft({...draft,url:e.target.value})}/></label>
        <label className="grid gap-1 text-sm sm:col-span-2">Description<input maxLength={240} className="sa-filter-input" value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
      </div>
      <p className="text-xs text-[var(--sa-muted)]">N’ajoutez jamais de lien contenant un secret ou un jeton d’accès.</p>
      <div className="flex flex-wrap gap-2"><button className="sa-primary-button rounded-lg px-4 py-2 text-sm" type="submit">Enregistrer</button><button className="rounded-lg border px-4 py-2 text-sm" type="button" onClick={()=>{setDraft(null);setEditing(null);setStatus("");}}>Annuler</button></div>
    </form>}
    <p role="status" className="text-sm text-[var(--sa-muted)]">{status}</p>
    {RESOURCE_CATEGORIES.filter(c=>filtered.some(item=>item.category===c)).map(c=><section key={c} className="space-y-3"><h2 className="text-sm font-semibold">{c}</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{filtered.filter(item=>item.category===c).map(item=>{
      const Icon=ICONS[item.category as keyof typeof ICONS] ?? FolderTree;
      return <article key={item.id} className="sa-reference-card flex min-w-0 flex-col gap-4 p-5">
        <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"><Icon size={19}/></span><div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{item.name}</h3><p className="truncate text-xs text-[var(--sa-muted)]">{new URL(item.url).hostname}</p></div><button type="button" aria-label={"Modifier "+item.name} className="rounded-lg p-2" onClick={()=>{setEditing(item.id);setDraft({name:item.name,category:item.category,description:item.description,url:item.url});setStatus("");}}><Settings size={16}/></button></div>
        <p className="min-h-10 text-sm text-[var(--sa-muted)]">{item.description || "Accès externe"}</p>
        {monitoring && <HealthIndicator check={DEFAULT_RESOURCES.some(r=>r.id===item.id && r.url===item.url) ? checks.find(check=>check.id===item.id) : undefined}/>}
        <div className="mt-auto flex items-center gap-2"><a href={item.url} target="_blank" rel="noopener noreferrer" className="sa-primary-button flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm">Ouvrir <ExternalLink size={15}/></a><button type="button" aria-label={"Supprimer "+item.name} className="rounded-lg border p-2.5" onClick={()=>setPendingDelete(item.id)}><Trash2 size={16}/></button></div>
        {pendingDelete===item.id&&<div className="flex flex-wrap items-center gap-2 text-xs"><span>Retirer ce raccourci ?</span><button type="button" className="rounded border px-2 py-1" onClick={()=>{if(persist(resources.filter(r=>r.id!==item.id))){setPendingDelete(null);setStatus("Raccourci supprimé.");}}}>Confirmer</button><button type="button" className="px-2 py-1" onClick={()=>setPendingDelete(null)}>Annuler</button></div>}
      </article>;
    })}</div></section>)}
    {!filtered.length&&<div className="sa-reference-card p-6 text-center text-sm">Aucune ressource trouvée.</div>}
    <button type="button" className="text-xs underline text-[var(--sa-muted)]" onClick={()=>{if(window.confirm("Remplacer les raccourcis personnalisés par la liste initiale ?")&&persist(DEFAULT_RESOURCES)){setStatus("Liste initiale restaurée.");}}}>Restaurer les raccourcis initiaux</button>
  </section>;
}
