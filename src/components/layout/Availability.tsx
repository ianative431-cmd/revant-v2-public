"use client";

import { useEffect } from "react";

// Unmount open screens on confirmed maintenance. Network loss still uses the existing offline reader.
export default function Availability() {
  useEffect(() => {
    let alive = true;
    let checking = false;
    async function check() {
      if (checking || document.hidden || !navigator.onLine) return;
      checking = true;
      try {
        const result = await fetch("/legal/disponibilite", {
          method: "HEAD", credentials: "omit", cache: "no-store", redirect: "error",
          signal: AbortSignal.timeout(6000),
        });
        if (alive && result.status === 503 && result.headers.get("X-Revant-Maintenance") === "active") {
          window.location.replace("/legal");
        }
      } catch {
        // The server enforces the gate independently of this notice.
      } finally {
        checking = false;
      }
    }
    const timer = window.setInterval(check, 30000);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return null;
}
