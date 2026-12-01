"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, LockOpen, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { syncOfflineSuspensionRequests } from "./offline-actions";

type PendingRequest = { id: string; userId: string; suspended: boolean; expectedSuspended: boolean; reason: string; createdAt: string };
type OfflineStore = {
  createVault(passphrase: string): Promise<boolean>;
  unlockVault(passphrase: string): Promise<boolean>;
  lockVault(): void;
  hasVault(): Promise<boolean>;
  isUnlocked(): boolean;
  getPendingSuspensions(): PendingRequest[];
  removePendingSuspensions(ids: string[]): Promise<void>;
};
declare global { interface Window { RevantOfflineStore?: OfflineStore } }

function loadStore(): Promise<OfflineStore> {
  if (window.RevantOfflineStore) return Promise.resolve(window.RevantOfflineStore);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-revant-offline-store="true"]');
    const script = existing ?? document.createElement("script");
    const done = () => window.RevantOfflineStore ? resolve(window.RevantOfflineStore) : reject(new Error("Le coffre local est indisponible."));
    script.addEventListener("load", done, { once: true });
    script.addEventListener("error", () => reject(new Error("Impossible de charger le coffre local.")), { once: true });
    if (!existing) { script.src = "/admin/offline-store.js"; script.async = true; script.dataset.revantOfflineStore = "true"; document.head.appendChild(script); }
  });
}

export default function AdminOfflineStatus() {
  const router = useRouter();
  const [online, setOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [hasVault, setHasVault] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    try {
      const store = await loadStore();
      const exists = await store.hasVault();
      const open = store.isUnlocked();
      setHasVault(exists);
      setUnlocked(open);
      setPendingCount(open ? store.getPendingSuspensions().length : 0);
    } catch { setHasVault(false); setUnlocked(false); setPendingCount(0); }
  }, []);

  const syncQueue = useCallback(async (force = false) => {
    if (!navigator.onLine || (busy && !force)) return;
    setBusy(true);
    try {
      const store = await loadStore();
      if (!store.isUnlocked()) return;
      const requests = store.getPendingSuspensions();
      if (!requests.length) { setMessage("Aucune demande en attente."); return; }
      const response = await syncOfflineSuspensionRequests(requests);
      if (response.error) { setMessage(response.error); return; }
      const completed = response.results.filter((item) => item.status === "applied" || item.status === "already_applied").map((item) => item.id);
      if (completed.length) await store.removePendingSuspensions(completed);
      const rejected = response.results.filter((item) => item.status === "rejected").length;
      setMessage(`${completed.length} demande(s) confirmée(s) par le serveur${rejected ? ` · ${rejected} à vérifier` : ""}.`);
      await refresh();
      window.dispatchEvent(new Event("revant:offline-queue-changed"));
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Synchronisation impossible.");
    } finally { setBusy(false); }
  }, [busy, refresh, router]);

  useEffect(() => {
    const updateOnline = () => { setOnline(navigator.onLine); void refresh(); if (navigator.onLine) void syncQueue(); };
    const onQueue = () => { void refresh(); if (navigator.onLine) void syncQueue(); };
    const onUnlock = () => { void refresh(); };
    const initialRefresh = window.requestAnimationFrame(() => { void refresh(); });
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    window.addEventListener("revant:offline-queue-changed", onQueue);
    window.addEventListener("revant:offline-vault-unlocked", onUnlock);
    const onVisibility = () => { if (document.visibilityState === "visible") { void refresh(); if (navigator.onLine) void syncQueue(); } };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.cancelAnimationFrame(initialRefresh); window.removeEventListener("online", updateOnline); window.removeEventListener("offline", updateOnline); window.removeEventListener("revant:offline-queue-changed", onQueue); window.removeEventListener("revant:offline-vault-unlocked", onUnlock); document.removeEventListener("visibilitychange", onVisibility); };
  }, [refresh, syncQueue]);

  async function createOrUnlock() {
    setBusy(true); setMessage("");
    try {
      const store = await loadStore();
      if (hasVault) await store.unlockVault(passphrase);
      else await store.createVault(passphrase);
      setPassphrase("");
      await refresh();
      setMessage(hasVault ? "Coffre local déverrouillé." : "Coffre local chiffré créé sur cet appareil.");
      window.dispatchEvent(new Event("revant:offline-vault-unlocked"));
      if (navigator.onLine) await syncQueue(true);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Opération impossible."); }
    finally { setBusy(false); }
  }

  async function lock() {
    try { (await loadStore()).lockVault(); await refresh(); setMessage("Coffre local verrouillé."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Verrouillage impossible."); }
  }

  return <details className="sa-offline-status">
    <summary aria-label="État hors ligne Super Admin">
      {online ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{online ? "En ligne" : "Hors ligne"}</span>
      <span className={unlocked ? "sa-offline-lock-open" : "sa-offline-lock-closed"}>{unlocked ? <LockOpen size={13}/> : <Lock size={13}/>}</span>
      {pendingCount > 0 && <b>{pendingCount}</b>}
    </summary>
    <div className="sa-offline-popover">
      <strong>Mode local Super Admin</strong>
      <p>Les archives de notifications sont chiffrées sur cet appareil. Les demandes de suspension restent locales jusqu’à leur confirmation par le serveur.</p>
      {!unlocked ? <div className="sa-offline-unlock">
        <label htmlFor="sa-offline-passphrase">{hasVault ? "Phrase secrète locale" : "Créer une phrase secrète locale"}</label>
        <input id="sa-offline-passphrase" type="password" autoComplete="new-password" minLength={12} value={passphrase} onChange={(event) => setPassphrase(event.target.value)} placeholder="12 caractères minimum"/>
        <button type="button" disabled={busy || passphrase.length < 12} onClick={() => void createOrUnlock()}>{busy ? "Patiente…" : hasVault ? "Déverrouiller" : "Créer le coffre"}</button>
      </div> : <div className="sa-offline-actions">
        <span>{pendingCount} demande(s) locale(s) en attente</span>
        <button type="button" disabled={!online || busy || pendingCount === 0} onClick={() => void syncQueue()}><RefreshCw size={13}/>{busy ? "Synchronisation…" : "Synchroniser"}</button>
        <button type="button" className="sa-offline-lock-button" onClick={() => void lock()}>Verrouiller</button>
      </div>}
      {message && <p role="status" className="sa-offline-message">{message}</p>}
      <a className="sa-offline-archive-link" href="/admin/offline.html">Ouvrir l’archive hors ligne</a>
      {!online && <p className="sa-offline-note">Aucune décision globale n’est appliquée sans réponse du serveur. La synchronisation reprend lorsque la connexion revient et que l’espace est déverrouillé.</p>}
    </div>
  </details>;
}
