"use client";

import { useState, type FormEvent } from "react";
import { createAdminTeamInviteAction } from "./actions";
import { Copy, Link2, Mail, ShieldCheck } from "lucide-react";

const PERMISSIONS = [
  { key: "users.view", label: "Consulter les utilisateurs" },
  { key: "users.manage", label: "Gérer les utilisateurs" },
  { key: "products.view", label: "Consulter les produits" },
  { key: "products.manage", label: "Gérer les produits" },
  { key: "shops.view", label: "Consulter les boutiques" },
  { key: "shops.manage", label: "Gérer les boutiques" },
  { key: "catalog.manage", label: "Gérer le catalogue" },
  { key: "support.manage", label: "Gérer le support et les commandes" },
  { key: "marketing.manage", label: "Gérer le marketing" },
] as const;

export default function AdminTeamInviteComposer({ permissions }: { permissions: ReadonlyArray<{ key: string; label: string }> }) {
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<string[]>(() => permissions.some((permission) => permission.key === "users.view") ? ["users.view"] : permissions[0] ? [permissions[0].key] : []);
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  function togglePermission(key: string) {
    setSelected((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInviteUrl("");
    setCopied(false);
    setBusy(true);
    try {
      const result = await createAdminTeamInviteAction(email, selected);
      if (result.error || !result.inviteUrl) {
        setError(result.error || "Impossible de créer l’invitation.");
      } else {
        setInviteUrl(result.inviteUrl);
      }
    } catch {
      setError("Impossible de créer l’invitation. Vérifie les droits et réessaie.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setError("");
    } catch {
      setError("La copie automatique n’est pas disponible sur cet appareil. Sélectionne le lien pour le copier.");
    }
  }

  return <div className="space-y-4">
    <form onSubmit={submit} className="space-y-4">
      <label className="grid gap-1.5 text-xs font-semibold text-[#344054]">Adresse e-mail du collaborateur
        <span className="relative"><Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#98A2B3]"/><input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="collaborateur@exemple.com" className="sa-filter-input w-full pl-9"/></span>
      </label>
      <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="mb-2 text-xs font-semibold text-[#344054]">Permissions accordées après acceptation</legend>
        {permissions.map((permission) => <label key={permission.key} className="flex items-center gap-2 rounded-lg border border-[#EAECF0] p-3 text-[11px] text-[#475467]">
          <input type="checkbox" checked={selected.includes(permission.key)} onChange={() => togglePermission(permission.key)} className="accent-[#FF914D]"/>{permission.label}
        </label>)}
      </fieldset>
      <p className="text-[11px] leading-relaxed text-[#667085]">L’invitation est valable 24 heures, à usage unique et liée à cette adresse e-mail. Copie le lien généré et transmets-le au collaborateur par le canal de ton choix.</p>
      <button type="submit" disabled={busy || selected.length === 0} className="sa-primary-button inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50">
        <Link2 size={15}/>{busy ? "Création…" : "Créer une invitation"}
      </button>
    </form>
    {error && <p role="alert" className="rounded-lg border border-[#F2C7C7] bg-[#FFF5F5] p-3 text-xs text-[#B42318]">{error}</p>}
    {inviteUrl && <div className="space-y-2 rounded-xl border border-[#D6EBDD] bg-[#F5FBF7] p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#167447]"><ShieldCheck size={15}/>Invitation créée · expiration dans 24 heures</div>
      <input readOnly value={inviteUrl} aria-label="Lien d’invitation" onFocus={(event) => event.currentTarget.select()} className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-[11px] text-[#344054]"/>
      <button type="button" onClick={copyInvite} className="sa-outline-button inline-flex items-center gap-2">{copied ? <ShieldCheck size={14}/> : <Copy size={14}/>} {copied ? "Lien copié" : "Copier le lien"}</button>
    </div>}
  </div>;
}
