"use client";

import { useEffect, useState } from "react";
import { cachedRates, RATES_KEY, validRates } from "../../../public/offline/region.js";

export function useRates(enabled: boolean) {
  const [rates, setRates] = useState<ReturnType<typeof validRates>>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function refresh() {
      setLoading(true);
      setRates((previous) => validRates(previous) ?? cachedRates());
      try {
        const res = await fetch("/api/display-rates", { signal, credentials: "omit" });
        if (!res.ok) return;
        const next = validRates(await res.json());
        if (signal.aborted || !next) return;
        setRates(next);
        localStorage.setItem(RATES_KEY, JSON.stringify(next));
      } catch {
        // Keep fresh local rates on network or storage failure.
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 3600000);
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("online", refresh);
    };
  }, [enabled]);
  return { rates, loading };
}
