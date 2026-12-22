"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { clearLibrary } from "../../../public/offline/library.js";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function OfflineAccess() {
  const { t } = useRegion();
  const pathname = usePathname();
  const offline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );
  const [restricted, setRestricted] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!offline || !("serviceWorker" in navigator) || !("caches" in window)) return;
    let cancelled = false;
    void caches
      .match("/offline/index.html")
      .then((page) => {
        if (!cancelled) setReady(Boolean(page && navigator.serviceWorker.controller));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [offline]);

  useEffect(() => {
    if (!offline) return;
    // A client-side Next navigation expects an RSC response. Go directly to the
    // installed reader instead of requesting data which is unavailable offline.
    function onClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link = event.target instanceof Element && event.target.closest("a");
      if (!link || link.target || link.hasAttribute("download")) return;
      // The current LocalTabs tree already owns this destination. Let its
      // navigation handler update the address without an offline page reload.
      if (link.dataset.localPanel === "true") return;
      const target = new URL(link.href);
      if (target.origin !== location.origin || (target.hash && target.pathname === location.pathname)) return;
      event.preventDefault();
      event.stopPropagation();
      const local =
        ["/", "/favoris", "/categories", "/panier"].includes(target.pathname) ||
        /^\/produit\/[a-f0-9-]{36}$/i.test(target.pathname);
      if (!local || !ready) return setRestricted(true);
      window.location.assign(target.pathname);
    }
    function onSubmit(event: SubmitEvent) {
      if (!(event.target instanceof HTMLFormElement)) return;
      const form = event.target;
      if (form.method === "dialog") return;
      event.preventDefault();
      event.stopPropagation();
      if (ready && form.matches('.catalog-search [role="search"]')) {
        const search = new URL("/", location.origin);
        search.searchParams.set("q", String(new FormData(form).get("q") ?? "").slice(0, 120));
        location.assign(search.href);
      } else setRestricted(true);
    }
    const reset = () => setRestricted(false);
    window.addEventListener("online", reset);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      window.removeEventListener("online", reset);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [offline, ready]);

  if (!offline) return null;
  return (
    <aside role="status" className="network-note">
      <span>{restricted ? t("Cette action nécessite Internet.") : t("Connexion coupée")}</span>
      {ready && (
        <button type="button" onClick={() => location.assign(pathname === "/panier" ? "/panier" : "/")}>
          {pathname === "/panier" ? t("Panier hors ligne") : t("Catalogue hors ligne")}
        </button>
      )}
    </aside>
  );
}

export function ClearCatalogue() {
  const { t } = useRegion();
  const [message, setMessage] = useState("");
  async function clear() {
    try {
      await clearLibrary();
      setMessage(t("Articles hors ligne effacés. Ton panier et tes favoris sont conservés."));
    } catch {
      setMessage(t("Stockage indisponible sur cet appareil."));
    }
  }
  return (
    <div className="py-3">
      <button
        type="button"
        onClick={clear}
        className="min-h-11 text-sm font-semibold underline underline-offset-4"
      >
        {t("Effacer le catalogue hors ligne")}
      </button>
      <p className="text-xs leading-relaxed text-brand-muted" role="status">
        {message ||
          t("Jusqu’à 60 articles publics consultables pendant 7 jours sur cet appareil. Prix et stock à confirmer en ligne.")}
      </p>
    </div>
  );
}
