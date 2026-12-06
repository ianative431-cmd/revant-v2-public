export const DEFAULT_RESOURCES = [
  { id: "github", name: "GitHub", category: "Infrastructure", description: "Code source de Revant, branches et demandes de fusion.", url: "https://github.com/ianative431-cmd/revant-v2-public" },
  { id: "supabase", name: "Supabase", category: "Infrastructure", description: "Projet Revant, base de données, authentification et Edge Functions.", url: "https://supabase.com/dashboard/project/xugcmpnrigqfszyfufoc" },
  { id: "render", name: "Render · Super Admin", category: "Infrastructure", description: "Hébergement, journaux et déploiements du Super Admin.", url: "https://dashboard.render.com/web/srv-dca47m0jo6nc73a58kf0" },
  { id: "render-marketplace", name: "Render · Marketplace", category: "Infrastructure", description: "Service web de la marketplace.", url: "https://dashboard.render.com/web/srv-dau4356gekts73csif1g" },
  { id: "esms", name: "eSMS Africa", category: "Communication", description: "SMS, OTP et gestion du compte.", url: "https://sms.esmsafrica.io/" },
  { id: "amplitude", name: "Amplitude", category: "Analyse et marketing", description: "Statistiques et analyse des interactions.", url: "https://app.amplitude.com/" },
  { id: "supermetrics", name: "Supermetrics", category: "Analyse et marketing", description: "Rapports et performances marketing.", url: "https://hub.supermetrics.com/" },
  { id: "drive", name: "Google Drive", category: "Documents", description: "Documents et fichiers administratifs.", url: "https://drive.google.com/drive/my-drive" },
  { id: "whatsapp", name: "WhatsApp Business", category: "Communication", description: "Gestion des ressources WhatsApp Business dans Meta.", url: "https://business.facebook.com/" },
];

export const RESOURCE_CATEGORIES = ["Infrastructure", "Communication", "Analyse et marketing", "Documents", "Autres"];

export function safeResourceUrl(value) {
  try {
    const url = new URL(value.trim());
    // Links only: never retain credentials, tokens in queries or fragments.
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function parseResources(raw) {
  if (raw === null) return DEFAULT_RESOURCES;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_RESOURCES;
    const seen = new Set();
    return parsed.filter(item => {
      if (!item || typeof item.id !== "string" || seen.has(item.id) ||
          typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 ||
          typeof item.description !== "string" || item.description.length > 240 ||
          !RESOURCE_CATEGORIES.includes(item.category) ||
          typeof item.url !== "string" || !safeResourceUrl(item.url)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 100);
  } catch {
    return DEFAULT_RESOURCES;
  }
}
