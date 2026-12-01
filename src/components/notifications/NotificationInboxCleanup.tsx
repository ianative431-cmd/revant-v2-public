"use client";

import { useEffect } from "react";

export default function NotificationInboxCleanup() {
  useEffect(() => {
    try { localStorage.removeItem("revant-offline-notifications-user"); } catch { /* Storage may be unavailable. */ }
    if ("caches" in window) void caches.delete("revant-private-notifications-v1");
  }, []);
  return null;
}
