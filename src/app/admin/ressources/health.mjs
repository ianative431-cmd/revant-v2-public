// REVANT CORE — diagnostic signals. No provider credentials, custom URLs or paid actions.
export const HEALTH_TARGETS = [
  { id: "supabase", url: "https://status.supabase.com/api/v2/status.json", kind: "status" },
  { id: "render", url: "https://status.render.com/api/v2/status.json", kind: "status" },
  { id: "github", url: "https://www.githubstatus.com/api/v2/status.json", kind: "status" },
  { id: "render-marketplace", url: "https://revant-v2-ui-premium.onrender.com/", kind: "http" },
  { id: "esms", url: "https://sms.esmsafrica.io/", kind: "http" },
];

export function classifyStatus(indicator) {
  if (indicator === "none") return { level: "ok", message: "Aucun incident global signalé" };
  if (indicator === "minor" || indicator === "maintenance") return { level: "warning", message: "Dégradation ou maintenance globale signalée" };
  if (indicator === "major" || indicator === "critical") return { level: "error", message: "Incident global majeur signalé" };
  return { level: "unknown", message: "État global non confirmé" };
}
export function classifyHttp(code, elapsedMs) {
  if (code >= 500) return { level: "error", message: "Le point d’accès répond en erreur HTTP " + code + " ; cause à confirmer" };
  if (code >= 200 && code < 400) return { level: elapsedMs > 3000 ? "warning" : "ok", message: "Point d’accès joignable ; fonctionnement interne non vérifié" };
  return { level: "unknown", message: "Contrôle HTTP non concluant (" + code + ")" };
}

export async function checkHealth(target, fetcher = fetch) {
  const start = Date.now();
  const scope = target.kind === "status" ? "État public du fournisseur" : "Accessibilité HTTP uniquement";
  try {
    const response = await fetcher(target.url, {
      cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(6500),
      headers: { Accept: target.kind === "status" ? "application/json" : "text/html" },
    });
    const elapsedMs = Date.now() - start;
    let result;
    if (target.kind === "status") {
      if (!response.ok) result = { level: "unknown", message: "Flux public indisponible (" + response.status + ")" };
      else result = classifyStatus((await response.json())?.status?.indicator);
    } else {
      result = classifyHttp(response.status, elapsedMs);
      await response.body?.cancel().catch(() => {});
    }
    return { id: target.id, scope, elapsedMs, ...result };
  } catch {
    return { id: target.id, scope, elapsedMs: Date.now() - start, level: "unknown", message: "Contrôle non concluant ; réseau ou service à vérifier" };
  }
}
