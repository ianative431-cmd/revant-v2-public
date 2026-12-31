// All admin components must share a single in-memory vault and its lock timer.
let loading: Promise<RevantOfflineStoreAPI> | undefined;

export function loadStore(): Promise<RevantOfflineStoreAPI> {
  if (window.RevantOfflineStore) return Promise.resolve(window.RevantOfflineStore);
  if (loading) return loading;
  loading = new Promise<RevantOfflineStoreAPI>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/admin/offline-store.js";
    script.async = true;
    const fail = () => {
      loading = undefined;
      script.remove();
      reject(new Error("Impossible de charger le coffre local."));
    };
    script.onload = () => window.RevantOfflineStore ? resolve(window.RevantOfflineStore) : fail();
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}
