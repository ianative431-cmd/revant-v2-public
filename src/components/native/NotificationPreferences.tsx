"use client";
import { useEffect, useMemo, useState } from "react";
import AndroidNotifications from "./AndroidNotifications";
import { Capacitor } from "@capacitor/core";
async function worker() {
  const registration = await navigator.serviceWorker.getRegistration();
  if (registration?.active) return registration;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Notifications indisponibles. Recharge cette page.")), 6000),
    ),
  ]);
}
function matchesKey(subscription: PushSubscription, key: Uint8Array) {
  const bound = subscription.options.applicationServerKey;
  if (!bound) return true;
  const original = new Uint8Array(bound);
  return original.length === key.length && original.every((value, i) => value === key[i]);
}
async function isBound(subscription: PushSubscription) {
  const [association, key] = await Promise.all([
    fetch("/api/notifications/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkOnly: true, subscription: subscription.toJSON() }),
    }),
    fetch("/api/notifications/vapid-public-key", { cache: "no-store" }),
  ]);
  if (!association.ok || association.redirected || !key.ok) throw new Error();
  return (
    (await association.json()).registered === true &&
    matchesKey(subscription, publicKeyBytes((await key.json()).publicKey))
  );
}
type Role =
  | "super_admin"
  | "admin"
  | "moderator"
  | "finance_admin"
  | "support_admin"
  | "kyc_admin"
  | "catalog_admin"
  | "associate"
  | "seller"
  | "buyer";
type Preferences = {
  orders: boolean;
  payments: boolean;
  messages: boolean;
  deliveries: boolean;
  delivery_assignments: boolean;
  delivery_pickups: boolean;
  delivery_completed: boolean;
  delivery_issues: boolean;
  promotions: boolean;
  security: boolean;
  system: boolean;
  payouts: boolean;
  shop_updates: boolean;
  team_tasks: boolean;
  support: boolean;
  kyc: boolean;
  referrals: boolean;
  web_push_enabled: boolean;
  sound_enabled: boolean;
};
const DEFAULTS: Preferences = {
  orders: true,
  payments: true,
  messages: true,
  deliveries: true,
  delivery_assignments: true,
  delivery_pickups: true,
  delivery_completed: true,
  delivery_issues: true,
  promotions: false,
  security: true,
  system: true,
  payouts: true,
  shop_updates: true,
  team_tasks: true,
  support: true,
  kyc: true,
  referrals: false,
  web_push_enabled: true,
  sound_enabled: true,
};
const ADMIN_ROLES: Role[] = [
  "super_admin",
  "admin",
  "moderator",
  "finance_admin",
  "support_admin",
  "kyc_admin",
  "catalog_admin",
  "associate",
];
type Option = { key: keyof Preferences; label: string; description: string };
function publicKeyBytes(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
export default function NotificationPreferences({
  roles = [],
  isDriver = false,
}: {
  roles?: Role[];
  isDriver?: boolean;
}) {
  const [preferences, setPreferences] = useState<Preferences>(DEFAULTS);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [pushStatus, setPushStatus] = useState<"loading" | "unsupported" | "disabled" | "enabled" | "denied">(
    "loading",
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [native, setNative] = useState(false);
  const [android, setAndroid] = useState(false);
  const [testing, setTesting] = useState(false);
  const options = useMemo(() => {
    const entries = new Map<keyof Preferences, Option>();
    const add = (items: Option[]) =>
      items.forEach((item) => {
        if (!entries.has(item.key)) entries.set(item.key, item);
      });
    if (
      roles.includes("buyer") ||
      (!roles.includes("seller") && !roles.some((r) => ADMIN_ROLES.includes(r)))
    ) {
      add([
        {
          key: "orders",
          label: "Commandes et achats",
          description: "Confirmation, préparation et suivi de tes achats",
        },
        { key: "payments", label: "Paiements", description: "Paiements confirmés, remboursements et reçus" },
        { key: "deliveries", label: "Livraisons", description: "Départ, progression et remise des colis" },
        { key: "messages", label: "Messages", description: "Nouveaux messages et réponses" },
        {
          key: "support",
          label: "Support et réclamations",
          description: "Réponses de l’assistance et suivi des dossiers",
        },
        { key: "kyc", label: "Vérification du compte", description: "Évolution de tes vérifications" },
        {
          key: "promotions",
          label: "Offres et promotions",
          description: "Offres commerciales et nouveautés Revant",
        },
      ]);
    }
    if (roles.includes("seller")) {
      add([
        {
          key: "orders",
          label: "Commandes et ventes",
          description: "Nouvelles commandes, préparation et annulations",
        },
        {
          key: "payments",
          label: "Paiements des ventes",
          description: "Paiements, remboursements et règlements",
        },
        {
          key: "payouts",
          label: "Retraits et versements",
          description: "État des retraits et versements vendeur",
        },
        {
          key: "shop_updates",
          label: "Ma boutique et mes produits",
          description: "Validation, modération et changements de boutique",
        },
        { key: "deliveries", label: "Livraisons", description: "Collecte, expédition et incidents" },
        { key: "messages", label: "Messages clients", description: "Nouveaux messages et réponses" },
        {
          key: "support",
          label: "Support et réclamations",
          description: "Litiges et demandes liés à ta boutique",
        },
        { key: "kyc", label: "Vérification du compte", description: "Évolution de tes vérifications" },
        { key: "referrals", label: "Parrainages", description: "Invitations et récompenses" },
      ]);
    }
    if (roles.some((r) => ADMIN_ROLES.includes(r))) {
      add([
        { key: "orders", label: "Commandes", description: "Activité des commandes" },
        { key: "payments", label: "Paiements", description: "Encaissements et remboursements" },
        { key: "payouts", label: "Retraits", description: "Demandes et règlements" },
        { key: "deliveries", label: "Livraisons", description: "Suivi logistique" },
        { key: "messages", label: "Messages", description: "Échanges avec les utilisateurs" },
        {
          key: "shop_updates",
          label: "Boutiques et catalogue",
          description: "Modération et changements de statut",
        },
        {
          key: "team_tasks",
          label: "Activités de l’équipe",
          description: "Affectations, tâches et changements de responsabilité",
        },
        {
          key: "support",
          label: "Support et réclamations",
          description: "Tickets, litiges et demandes clients",
        },
        { key: "kyc", label: "Vérifications KYC", description: "Dossiers à examiner et décisions" },
        { key: "security", label: "Sécurité", description: "Connexions, appareils et alertes sensibles" },
      ]);
    }
    if (isDriver)
      add([
        {
          key: "delivery_assignments",
          label: "Nouvelles missions",
          description: "Nouvelle course ou livraison qui t’est attribuée",
        },
        {
          key: "delivery_pickups",
          label: "Collecte et prise en charge",
          description: "Colis prêt, adresse de retrait et consignes de collecte",
        },
        {
          key: "delivery_completed",
          label: "Livraisons terminées",
          description: "Confirmation de remise et preuve de livraison",
        },
        {
          key: "delivery_issues",
          label: "Incidents de livraison",
          description: "Client absent, adresse incorrecte, retard et réclamation",
        },
      ]);
    add([
      {
        key: "security",
        label: "Sécurité du compte",
        description: "Alertes de connexion et événements sensibles",
      },
      {
        key: "system",
        label: "Informations Revant",
        description: "Maintenance, changements importants et annonces",
      },
    ]);
    return [...entries.values()];
  }, [roles, isDriver]);
  useEffect(() => {
    let active = true;
    fetch("/api/native/notification-preferences", { credentials: "same-origin", cache: "no-store" })
      .then(async (r) => {
        if (!r.ok || r.redirected) throw new Error();
        return r.json() as Promise<Partial<Preferences>>;
      })
      .then((data) => {
        if (active) setPreferences({ ...DEFAULTS, ...data });
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setMessage("Préférences indisponibles. Recharge la page avant toute modification.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const isAndroid = Capacitor.getPlatform() === "android";
    if (isAndroid || window.RevantNative) {
      Promise.resolve().then(() => {
        if (active) {
          setNative(!isAndroid);
          setAndroid(isAndroid);
        }
      });
      return () => {
        active = false;
      };
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      Promise.resolve().then(() => {
        if (active) setPushStatus("unsupported");
      });
    } else if (Notification.permission === "denied") {
      Promise.resolve().then(() => {
        if (active) setPushStatus("denied");
      });
    } else {
      worker()
        .then((reg) => reg.pushManager.getSubscription())
        .then(async (sub) => {
          const bound = sub && Notification.permission === "granted" && (await isBound(sub));
          if (active) setPushStatus(bound ? "enabled" : "disabled");
        })
        .catch(() => {
          if (active) {
            setPushStatus("disabled");
            setMessage("Appareil non vérifié. Réessaie l’activation.");
          }
        });
    }
    return () => {
      active = false;
    };
  }, []);
  async function savePreferences() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/native/notification-preferences", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      if (!response.ok || response.redirected) throw new Error();
      setMessage("Préférences enregistrées.");
    } catch {
      setMessage("Impossible d’enregistrer les préférences.");
    } finally {
      setSaving(false);
    }
  }
  async function enableWebPush() {
    setPushBusy(true);
    setMessage("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
        throw new Error("Ce navigateur ne prend pas en charge les notifications Web.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushStatus(permission === "denied" ? "denied" : "disabled");
        throw new Error(
          permission === "denied"
            ? "Autorisation refusée. Autorise les notifications dans les réglages du navigateur."
            : "Autorisation non accordée.",
        );
      }
      const keyResponse = await fetch("/api/notifications/vapid-public-key", { cache: "no-store" });
      if (!keyResponse.ok) throw new Error("Le service de notifications n’est pas configuré.");
      const { publicKey } = (await keyResponse.json()) as { publicKey: string };
      const registration = await worker();
      const applicationServerKey = publicKeyBytes(publicKey);
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !matchesKey(subscription, applicationServerKey)) {
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      const saved = await fetch("/api/notifications/subscription", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          deviceLabel: navigator.userAgent.slice(0, 80),
        }),
      });
      if (!saved.ok || saved.redirected) throw new Error("Impossible d’enregistrer cet appareil.");
      setPushStatus("enabled");
      setMessage("Appareil enregistré. Enregistre aussi tes préférences de réception.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Activation impossible.");
    } finally {
      setPushBusy(false);
    }
  }
  async function disableWebPush() {
    setPushBusy(true);
    setMessage("");
    try {
      const registration = await worker();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const removed = await fetch("/api/notifications/subscription", {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        if (!removed.ok || removed.redirected)
          throw new Error("Impossible de retirer cet appareil du compte.");
        await subscription.unsubscribe();
      }
      setPushStatus("disabled");
      setMessage("Notifications désactivées sur cet appareil.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Désactivation impossible.");
    } finally {
      setPushBusy(false);
    }
  }
  async function testPush() {
    setTesting(true);
    setMessage("");
    try {
      const response = await fetch("/api/notifications/self-test", {
        method: "POST",
        headers: { "X-Revant-Action": "test-push" },
      });
      const result = await response.json();
      setMessage(
        response.ok && result.queued
          ? result.message ?? "Test demandé. Vérifie les notifications de tes appareils enregistrés."
          : (result.error ?? "Test indisponible."),
      );
    } catch {
      setMessage("Test impossible. Vérifie ta connexion.");
    } finally {
      setTesting(false);
    }
  }
  return (
    <section className="mb-5 rounded-2xl border border-brand-border bg-brand-surface p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="text-base font-bold text-brand-text">Mes préférences de notification</h2>
        <p className="mt-1 text-xs leading-relaxed text-brand-muted">
          Les catégories affichées dépendent de tes rôles. Ton historique reste disponible même sans alerte.
        </p>
      </div>
      <div className="mt-4 divide-y divide-brand-border">
        {options.map((option) => (
          <label key={option.key} className="flex cursor-pointer items-center justify-between gap-4 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-brand-text">{option.label}</span>
              <span className="mt-0.5 block text-xs text-brand-muted">{option.description}</span>
            </span>
            <input
              type="checkbox"
              checked={preferences[option.key]}
              disabled={loading || saving || failed}
              onChange={(e) => setPreferences((current) => ({ ...current, [option.key]: e.target.checked }))}
              className="h-5 w-5 shrink-0 accent-[var(--brand-accent)]"
            />
          </label>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-brand-border bg-brand-bg p-3">
        <h3 className="text-sm font-bold text-brand-text">Réception sur tes appareils</h3>
        <label className="mt-3 flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold text-brand-text">Notifications push</span>
            <span className="block text-xs text-brand-muted">
              Active ce réglage, enregistre, puis autorise chaque appareil.
            </span>
          </span>
          <input
            type="checkbox"
            checked={preferences.web_push_enabled}
            disabled={loading || saving || failed}
            onChange={(e) => setPreferences((v) => ({ ...v, web_push_enabled: e.target.checked }))}
            className="h-5 w-5 accent-[var(--brand-accent)]"
          />
        </label>
        <label className="mt-3 flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold text-brand-text">Son et vibration</span>
            <span className="block text-xs text-brand-muted">
              Selon les capacités et réglages de l’appareil
            </span>
          </span>
          <input
            type="checkbox"
            checked={preferences.sound_enabled}
            disabled={loading || saving || failed}
            onChange={(e) => setPreferences((v) => ({ ...v, sound_enabled: e.target.checked }))}
            className="h-5 w-5 accent-[var(--brand-accent)]"
          />
        </label>
        <AndroidNotifications />
        {android || native ? null : pushStatus === "unsupported" ? (
          <p className="mt-3 text-xs text-brand-muted">
            Navigateur non compatible. Sur iPhone, ajoute Revant à l’écran d’accueil puis ouvre-le depuis son
            icône (iOS 16.4 ou plus récent).
          </p>
        ) : pushStatus === "denied" ? (
          <p className="mt-3 text-xs text-red-700">
            L’autorisation a été refusée. Modifie-la dans les réglages du navigateur ou du téléphone.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {pushStatus === "enabled" ? (
              <button
                type="button"
                onClick={disableWebPush}
                disabled={pushBusy}
                className="rounded-full border border-brand-border px-3 py-2 text-xs font-bold text-brand-text disabled:opacity-50"
              >
                {pushBusy ? "Patiente…" : "Désactiver sur cet appareil"}
              </button>
            ) : (
              <button
                type="button"
                onClick={enableWebPush}
                disabled={pushBusy || pushStatus === "loading"}
                className="rounded-full bg-brand-accent px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {pushBusy ? "Activation…" : "Activer les notifications sur cet appareil"}
              </button>
            )}
          </div>
        )}
        {native && (
          <button
            type="button"
            onClick={() => window.RevantNative?.requestPushPermission?.()}
            className="mt-3 rounded-full border border-brand-border px-3 py-2 text-xs font-bold text-brand-text"
          >
            Configurer les notifications de l’application
          </button>
        )}
        <button
          type="button"
          disabled={saving || testing || loading || failed || pushBusy}
          onClick={testPush}
          className="mt-3 min-h-11 rounded-full border border-brand-border px-4 text-xs font-bold text-brand-text disabled:opacity-50"
        >
          {testing ? "Demande en cours…" : "Tester sur mes appareils"}
        </button>
        <p className="mt-2 text-xs text-brand-muted">
          Le test utilise tes préférences enregistrées et vise uniquement les appareils de ton compte.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="text-xs text-brand-muted">
          {message}
        </p>
        <button
          type="button"
          onClick={savePreferences}
          disabled={loading || saving || failed}
          className="rounded-full border border-brand-border px-4 py-2 text-xs font-semibold text-brand-text disabled:opacity-50"
        >
          {saving ? "Enregistrement…" : "Enregistrer mes préférences"}
        </button>
      </div>
    </section>
  );
}
