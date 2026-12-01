"use client";

import { useEffect } from "react";

type Campaign = { id: string; title: string; body: string | null; notification_type: string; audience: string; status: string; recipient_count: number; created_at: string; image_url: string | null; accent_color: string | null };
type Store = { isUnlocked(): boolean; saveNews(items: Campaign[]): Promise<boolean> };
declare global { interface Window { RevantOfflineStore?: Store } }

export default function AdminNotificationsOfflineCache({ campaigns }: { campaigns: Campaign[] }) {
  useEffect(() => {
    let cancelled = false;
    async function save() {
      if (!navigator.onLine) return;
      if (!window.RevantOfflineStore) {
        const script = document.createElement("script");
        script.src = "/admin/offline-store.js";
        script.dataset.revantOfflineStore = "true";
        script.onload = () => { if (!cancelled) void save(); };
        document.head.appendChild(script);
        return;
      }
      if (window.RevantOfflineStore.isUnlocked()) await window.RevantOfflineStore.saveNews(campaigns.filter((campaign) => campaign.notification_type === "system"));
    }
    const onUnlock = () => { void save(); };
    void save();
    window.addEventListener("revant:offline-vault-unlocked", onUnlock);
    return () => { cancelled = true; window.removeEventListener("revant:offline-vault-unlocked", onUnlock); };
  }, [campaigns]);
  return null;
}
