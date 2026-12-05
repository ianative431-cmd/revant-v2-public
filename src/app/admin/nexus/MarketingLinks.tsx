"use client";
import {useState} from "react";
const MARKETPLACE="https://revant-v2-ui-premium.onrender.com";
export default function MarketingLinks({products}:{products:{id:string;name:string}[]}){
  const [productId,setProductId]=useState(products[0]?.id??"");
  const [status,setStatus]=useState("");
  const url=productId?MARKETPLACE+"/offre/"+encodeURIComponent(productId):"";
  async function copy(){
    try{await navigator.clipboard.writeText(url);setStatus("Lien copié.");}catch{setStatus("Copie automatique indisponible. Sélectionne le lien.");}
  }
  return <section className="sa-reference-card space-y-4 p-5">
    <h2 className="text-lg font-bold">Marketing Studio — pages produits</h2>
    <p className="text-xs text-[var(--sa-muted)]">Une page promotionnelle reprend le catalogue en temps réel. Aucun prix ou stock artificiel et aucun accès administratif depuis le lien public.</p>
    {products.length===0?<p>Aucun produit actif et disponible.</p>:<>
      <label className="grid gap-2 text-sm font-semibold">Produit<select className="sa-filter-input" value={productId} onChange={e=>{setProductId(e.target.value);setStatus("");}}>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <input aria-label="Lien public de la page" readOnly value={url} className="sa-filter-input w-full"/>
      <div className="flex flex-wrap gap-2"><a href={url} target="_blank" rel="noopener noreferrer" className="sa-primary-button rounded-lg px-4 py-3 text-sm">Ouvrir la page publique</a><button type="button" onClick={copy} className="rounded-lg border px-4 py-3 text-sm">Copier le lien</button></div>
      <p role="status" className="text-xs">{status}</p>
    </>}
  </section>;
}
