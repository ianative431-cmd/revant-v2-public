"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Radio } from "lucide-react";

// Stored by the service worker only after showNotification completes.
// The private cache is removed at sign-out, independently of the public offline reader.
const cacheName = "revant-private-notifications-v1";
const localKey = "/__revant_local_push_test__";
const day = 24 * 60 * 60 * 1000;

async function confirmedHere(id: string) {
  try {
    const cache = await caches.open(cacheName);
    const entry = await cache.match(localKey);
    if (entry) {
      const record = await entry.json();
      const age = Date.now() - record.at;
      if (age >= 0 && age <= day && record.id === id) return true;
      if (age > day) await cache.delete(localKey);
    }
  } catch {
    // Some browsers disable Cache Storage in private mode.
  }
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const visible = await registration?.getNotifications?.();
    return visible?.some((n) => n.data?.notificationId === id) ?? false;
  } catch {
    return false;
  }
}

export default function LastPushReceipt({ id, result }: { id: string; result: string | null }) {
  const [confirmed, setConfirmed] = useState("");
  useEffect(() => {
    let live = true;
    const check = async () => {
      if ((await confirmedHere(id)) && live) setConfirmed(id);
    };
    const receive = (event: MessageEvent) => {
      if (event.data?.type === "revant-test-shown" && event.data.id === id) setConfirmed(id);
    };
    navigator.serviceWorker?.addEventListener("message", receive);
    window.addEventListener("pageshow", check);
    void check();
    return () => {
      live = false;
      navigator.serviceWorker?.removeEventListener("message", receive);
      window.removeEventListener("pageshow", check);
    };
  }, [id]);

  const displayed = confirmed === id;
  const Icon = displayed ? CircleCheck : Radio;
  return (
    <div role="status" className="mt-3 flex items-start gap-3 rounded-2xl bg-brand-bg p-3 text-brand-text">
      <Icon size={20} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-bold">
          {displayed ? "Affichage confirmé sur cet appareil" : "Dernier test"}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-brand-muted">
          {displayed
            ? "Ton navigateur a affiché le test. Si la bannière était masquée, vérifie le mode Ne pas déranger."
            : result || "Test enregistré. Aucune confirmation d’affichage sur cet appareil pour le moment."}
        </p>
      </div>
    </div>
  );
}
