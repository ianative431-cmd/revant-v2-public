"use client";

import { useEffect, useState } from "react";
import { Ban, CheckCircle2, Clock3 } from "lucide-react";

type Store = { isUnlocked(): boolean; enqueueSuspension(input: { userId: string; suspended: boolean; expectedSuspended: boolean; reason: string }): Promise<{ id: string }>; getPendingSuspensions(): Array<{id:string;userId:string;suspended:boolean}>; removePendingSuspensions(ids:string[]): Promise<void> };
declare global { interface Window { RevantOfflineStore?: Store } }

async function getStore(): Promise<Store> {
  if (window.RevantOfflineStore) return window.RevantOfflineStore;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/admin/offline-store.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Le coffre local est indisponible."));
    document.head.appendChild(script);
  });
  if (!window.RevantOfflineStore) throw new Error("Le coffre local n’a pas démarré.");
  return window.RevantOfflineStore;
}

export default function OfflineSuspensionButton({ userId, suspended }: { userId: string; suspended: boolean }) {
  const [queued, setQueued] = useState(false);
  const [queuedId, setQueuedId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = async () => { try { const store = await getStore(); const item = store.getPendingSuspensions().find((entry) => entry.userId === userId); if (active) { setQueued(Boolean(item)); setQueuedId(item?.id ?? ""); } } catch { /* vault can be locked */ } };
    void refresh();
    window.addEventListener("revant:offline-queue-changed", refresh);
    return () => { active = false; window.removeEventListener("revant:offline-queue-changed", refresh); };
  }, [userId]);
  async function queue() {
    setBusy(true); setMessage("");
    try {
      const store = await getStore();
      if (!store.isUnlocked()) throw new Error("Déverrouille d’abord le coffre local dans la barre supérieure.");
      const action = await store.enqueueSuspension({ userId, suspended: !suspended, expectedSuspended: suspended, reason: suspended ? "Demande de réactivation préparée hors ligne" : "Demande de suspension préparée hors ligne" });
      setQueuedId(action.id);
      setQueued(true);
      setMessage("Demande enregistrée localement. Le compte n’est pas encore bloqué sur le serveur.");
      window.dispatchEvent(new Event("revant:offline-queue-changed"));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Demande impossible."); }
    finally { setBusy(false); }
  }
  async function cancel() {
    if (!queuedId) return;
    try { const store = await getStore(); await store.removePendingSuspensions([queuedId]); setQueued(false); setQueuedId(""); setMessage("Demande locale annulée."); window.dispatchEvent(new Event("revant:offline-queue-changed")); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Annulation impossible."); }
  }
  return <div className="sa-offline-suspension">
    <button type="button" disabled={busy || queued} onClick={() => void queue()} className="sa-offline-suspension-button">
      {queued ? <Clock3 size={13}/> : suspended ? <CheckCircle2 size={13}/> : <Ban size={13}/>}
      {busy ? "Enregistrement…" : queued ? "En attente" : suspended ? "Préparer la réactivation" : "Préparer la suspension"}
    </button>
    {queued && <button type="button" className="sa-offline-suspension-cancel" onClick={() => void cancel()}>Annuler</button>}
    {message && <span role="status" className="sa-offline-suspension-message">{message}</span>}
  </div>;
}
