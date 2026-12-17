"use client";

import { useEffect, useState } from "react";
import { BUILD_VERSION } from "@/generated/build-version";

export default function ServiceWorkerRegister() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    let disposed = false;
    let lastCheck = Date.now();

    const checkDeploymentVersion = async () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      try {
        const response = await fetch("/api/version", {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        if (
          !disposed &&
          typeof payload === "object" &&
          payload !== null &&
          "version" in payload &&
          typeof payload.version === "string" &&
          payload.version !== BUILD_VERSION
        ) {
          setUpdateAvailable(true);
        }
      } catch {
        // A temporary offline/network error should not interrupt shopping.
      }
    };

    const registerWorker = async () => {
      if (!("serviceWorker" in navigator)) return;
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        registration.active?.postMessage("check-reader");
      } catch (error) {
        if (process.env.NODE_ENV !== "production") {
          console.error("Revant: impossible d’enregistrer le service worker.", error);
        }
      }
    };

    const retryReader = () => navigator.serviceWorker?.controller?.postMessage("check-reader");
    void registerWorker();
    window.addEventListener("online", retryReader);
    const pollTimer = setInterval(checkDeploymentVersion, 300_000);
    document.addEventListener("visibilitychange", checkDeploymentVersion);
    return () => {
      disposed = true;
      window.removeEventListener("online", retryReader);
      clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", checkDeploymentVersion);
    };
  }, []);

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] z-[80] mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-white/20 bg-[#1f1d20] px-4 py-3 text-sm text-white shadow-2xl"
    >
      <span className="min-w-0">Une nouvelle version de Revant est disponible.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="shrink-0 rounded-xl bg-brand-accent px-3 py-2 font-semibold text-white"
      >
        Actualiser
      </button>
    </div>
  );
}
