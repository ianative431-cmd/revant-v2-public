"use client";

import { useEffect } from "react";

import { loadStore } from "./load-offline-store";

type Campaign = RevantOfflineCampaign;

export default function AdminNotificationsOfflineCache({ campaigns }: { campaigns: Campaign[] }) {
  useEffect(() => {
    let cancelled = false;
    async function save() {
      if (!navigator.onLine) return;
      try {
        const store = await loadStore();
        if (!cancelled && store.isUnlocked()) {
          await store.saveNews(campaigns.filter(c => c.notification_type === "system"));
        }
      } catch { /* The online registry remains available if local storage is unavailable. */ }
    }
    const onUnlock = () => { void save(); };
    void save();
    window.addEventListener("revant:offline-vault-unlocked", onUnlock);
    return () => { cancelled = true; window.removeEventListener("revant:offline-vault-unlocked", onUnlock); };
  }, [campaigns]);
  return null;
}
