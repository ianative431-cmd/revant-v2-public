"use client";
import { useEffect, useMemo, useState } from "react";
import { Bell, BellOff, ChevronDown, SlidersHorizontal } from "lucide-react";
import TestAlert from "@/components/notifications/TestAlert";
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
      signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkOnly: true, subscription: subscription.toJSON() }),
    }),
    fetch("/api/notifications/vapid-public-key", { cache: "no-store", signal: AbortSignal.timeout(12000) }),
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
  appleReady = false,
}: {
  roles?: Role[];
  isDriver?: boolean;
  appleReady?: boolean;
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
  const [androidReady, setAndroidReady] = useState(false);
  const [saved, setSaved] = useState(DEFAULTS);
  const dirty = (Object.keys(DEFAULTS) as (keyof Preferences)[]).some((k) => preferences[k] !== saved[k]);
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
    fetch("/api/native/notification-preferences", {
      signal: AbortSignal.timeout(12000),
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok || r.redirected) throw new Error();
        return r.json() as Promise<Partial<Preferences>>;
      })
      .then((data) => {
        if (active) {
          const current = { ...DEFAULTS, ...data };
          setPreferences(current);
          setSaved(current);
        }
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
          const bound =
            sub &&
            (!sub.expirationTime || sub.expirationTime > Date.now()) &&
            Notification.permission === "granted" &&
            (await isBound(sub));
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
        signal: AbortSignal.timeout(12000),
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      if (!response.ok || response.redirected) throw new Error();
      setSaved(preferences);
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
      const keyResponse = await fetch("/api/notifications/vapid-public-key", {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (!keyResponse.ok) throw new Error("Le service de notifications n’est pas configuré.");
      const { publicKey } = (await keyResponse.json()) as { publicKey: string };
      const registration = await worker();
      const applicationServerKey = publicKeyBytes(publicKey);
      let subscription = await registration.pushManager.getSubscription();
      if (
        subscription &&
        (!matchesKey(subscription, applicationServerKey) ||
          (subscription.expirationTime && subscription.expirationTime <= Date.now()))
      ) {
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      const saved = await fetch("/api/notifications/subscription", {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          deviceLabel: navigator.userAgent.slice(0, 80),
        }),
      });
      if (!saved.ok || saved.redirected) throw new Error("Impossible d’enregistrer cet appareil.");
      setPushStatus("enabled");
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof DOMException
          ? "Activation interrompue. Vérifie ta connexion et les autorisations du navigateur, puis réessaie."
          : error instanceof Error
            ? error.message
            : "Activation impossible.",
      );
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
          signal: AbortSignal.timeout(12000),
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

  const blocked = loading || saving || failed || pushBusy;
  const canReceive = saved.web_push_enabled;
  const onWeb = !native && !android;
  const current = pushStatus === "enabled";
  const status = failed
    ? "Réglages indisponibles"
    : loading || (onWeb && pushStatus === "loading")
      ? "Vérification de l’appareil…"
      : !canReceive
        ? "Alertes en pause"
        : android
          ? "Alertes Android"
          : native
            ? "Alertes iPhone et iPad"
            : current
              ? "Navigateur enregistré"
              : pushStatus === "denied"
                ? "Autorisation bloquée"
                : pushStatus === "unsupported"
                  ? "Installation requise"
                  : "Alertes sur ce téléphone";
  const primary =
    "inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-accent px-4 text-sm font-bold text-[var(--brand-accent-contrast)] disabled:opacity-50";
  const muted =
    "min-h-11 rounded-xl border border-brand-border px-4 text-sm font-semibold disabled:opacity-50";
  const Icon = !canReceive || (onWeb && pushStatus === "denied") ? BellOff : Bell;
  return (
    <section
      aria-label="Réglages des alertes"
      className="overflow-hidden rounded-3xl border border-brand-border bg-brand-surface text-brand-text shadow-sm"
    >
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--brand-accent)_14%,var(--brand-surface))]">
            <Icon size={23} aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold">{status}</h2>
            <p className="text-xs leading-relaxed text-brand-muted">
              {canReceive
                ? onWeb && current
                  ? "Ce navigateur peut recevoir les alertes de ton compte."
                  : "Choisis les alertes que tu veux recevoir sur ton appareil."
                : "Active les notifications dans les réglages ci-dessous, puis enregistre."}
            </p>
          </div>
        </div>
        <AndroidNotifications disabled={blocked || !canReceive} onRegistered={setAndroidReady} />
        {native &&
          (appleReady ? (
            <button
              type="button"
              className={primary}
              disabled={blocked || !canReceive}
              onClick={() => window.RevantNative?.requestPushPermission?.()}
            >
              Autoriser les alertes Apple
            </button>
          ) : (
            <p className="text-sm">
              Les alertes de l’application iOS sont en préparation. Sur iOS 16.4 ou plus récent, ouvre Revant
              dans Safari, choisis Partager puis « Sur l’écran d’accueil ». Lance Revant depuis son icône et
              ouvre Mon compte puis Notifications.
            </p>
          ))}
        {onWeb && pushStatus === "unsupported" && (
          <p className="text-sm leading-relaxed">
            Sur iPhone ou iPad à partir d’iOS 16.4, ouvre Revant dans Safari, touche Partager puis « Sur
            l’écran d’accueil ». Ouvre ensuite Revant depuis son icône. Sur Android, ouvre cette page dans
            Chrome, hors navigation privée.
          </p>
        )}
        {onWeb && pushStatus === "denied" && (
          <div className="space-y-2">
            <p className="text-sm leading-relaxed">
              Dans les paramètres du site ou de ton téléphone, autorise les notifications de Revant. Reviens
              ici pour terminer l’activation.
            </p>
            <button type="button" className={muted} onClick={() => window.location.reload()}>
              Revérifier l’autorisation
            </button>
          </div>
        )}
        {onWeb && (current || pushStatus === "disabled") && (
          <button
            type="button"
            className={current ? muted : primary}
            disabled={blocked || (!canReceive && !current)}
            onClick={current ? disableWebPush : enableWebPush}
          >
            {pushBusy ? "Mise à jour…" : current ? "Désactiver sur ce téléphone" : "Activer sur ce téléphone"}
          </button>
        )}
        {message && (
          <p role="status" className="text-sm leading-relaxed">
            {message}
          </p>
        )}
        {dirty ? (
          <p className="text-sm">Enregistre tes modifications avant le test.</p>
        ) : !saved.system && canReceive ? (
          <p className="text-sm">Pour tester, active aussi « Informations Revant » dans tes préférences.</p>
        ) : (
          canReceive &&
          (current || (native && appleReady) || (android && androidReady)) && <TestAlert disabled={blocked} />
        )}
      </div>
      <details data-inline-section="" className="border-t border-brand-border">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold sm:px-5">
          <SlidersHorizontal size={17} aria-hidden /> Mes préférences
          {dirty && <span className="text-xs text-brand-muted">À enregistrer</span>}
          <ChevronDown size={17} className="ml-auto" aria-hidden />
        </summary>
        <div className="px-4 pb-4 sm:px-5">
          <p className="pb-2 text-xs text-brand-muted">
            Ces réglages s’appliquent à tous tes appareils. Tu gardes ton historique même si les alertes sont
            en pause.
          </p>
          <div className="divide-y divide-brand-border">
            {(
              [
                {
                  key: "web_push_enabled",
                  label: "Notifications push",
                  description: "Autoriser l’envoi sur les appareils enregistrés",
                },
                {
                  key: "sound_enabled",
                  label: "Son et vibration",
                  description: "Selon les réglages de ton téléphone",
                },
                ...options,
              ] as Option[]
            ).map((option) => (
              <label
                key={option.key}
                className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-3"
              >
                <span>
                  <span className="block text-sm font-semibold">{option.label}</span>
                  <span className="block text-xs text-brand-muted">{option.description}</span>
                </span>
                <input
                  className="h-5 w-5 shrink-0 accent-[var(--brand-accent)]"
                  type="checkbox"
                  checked={preferences[option.key]}
                  disabled={blocked}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setMessage("");
                    setPreferences((current) => ({ ...current, [option.key]: checked }));
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      </details>
      {dirty && (
        <div className="border-t border-brand-border p-4">
          <button type="button" className={primary + " w-full"} onClick={savePreferences} disabled={blocked}>
            {saving ? "Enregistrement…" : "Enregistrer mes préférences"}
          </button>
        </div>
      )}
    </section>
  );
}
