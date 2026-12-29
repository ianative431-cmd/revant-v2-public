import { ADMIN_NAV, type AdminNavItem } from "./nav";

export const PROFILES = [
  {
    id: "operations",
    name: "Opérations",
    summary: "Comptes, boutiques, commandes et suivi quotidien",
    keys: [
      "users.view",
      "users.manage",
      "shops.view",
      "shops.manage",
      "products.view",
      "products.manage",
      "support.manage",
      "audit.view",
      "catalog.manage",
      "marketing.manage",
    ],
  },
  {
    id: "finance",
    name: "Finance",
    summary: "Paiements, factures, abonnements et consultation des boutiques",
    keys: ["finance.view", "shops.view"],
  },
  {
    id: "communication",
    name: "Communication",
    summary: "Messages à tous les utilisateurs, promotions, parrainages et produits",
    keys: ["marketing.manage", "messages.view", "products.view"],
  },
  {
    id: "support",
    name: "Support",
    summary: "Commandes, livraisons, litiges et assistance",
    keys: ["support.manage", "shops.view", "products.view"],
  },
  {
    id: "catalogue",
    name: "Catalogue",
    summary: "Produits, catégories et boutiques",
    keys: ["products.view", "products.manage", "catalog.manage", "shops.view", "shops.manage"],
  },
];
export const DELEGABLE = [
  ["users.view", "Voir les utilisateurs"],
  ["users.manage", "Gérer les utilisateurs"],
  ["shops.view", "Voir les boutiques"],
  ["shops.manage", "Gérer les boutiques"],
  ["products.view", "Voir les produits"],
  ["products.manage", "Gérer les produits"],
  ["support.manage", "Support et commandes"],
  ["catalog.manage", "Catégories"],
  ["marketing.manage", "Promotions"],
] as const;
export function profileKeys(ids: string[]) {
  if (!ids.length || ids.some((id) => !PROFILES.some((p) => p.id === id))) return [];
  return [...new Set(["team.manage", ...PROFILES.filter((p) => ids.includes(p.id)).flatMap((p) => p.keys)])];
}
export function canViewReferrals(role: string, keys: string[], profiles: string[]) {
  return (
    role === "super_admin" ||
    (role === "admin" &&
      profiles.includes("communication") &&
      keys.includes("marketing.manage") &&
      keys.includes("messages.view"))
  );
}
export function visiblePage(
  item: AdminNavItem,
  role: string,
  keys: string[],
  bound: boolean,
  profiles: string[] = [],
) {
  if (item.href === "/admin/parrainages") return canViewReferrals(role, keys, profiles);
  if (item.superAdminOnly && role !== "super_admin") return false;
  if (bound && item.href === "/admin/retraits") return false;
  if (item.href === "/admin/mon-equipe" && role !== "admin") return false;
  if (item.href === "/admin/messages")
    return keys.includes("messages.view") || keys.includes("support.manage");
  if (item.href === "/admin/analytics")
    return ["users.view", "shops.view", "products.view", "support.manage", "finance.view"].some((k) =>
      keys.includes(k),
    );
  return (item.requiredPermissions ?? []).every((k) => keys.includes(k));
}
export function workspacePages(keys: string[], role = "admin", bound = true, profiles: string[] = []) {
  return ADMIN_NAV.filter((i) => i.ready && visiblePage(i, role, keys, bound, profiles));
}
