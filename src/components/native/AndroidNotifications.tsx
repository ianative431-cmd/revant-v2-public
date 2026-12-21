"use client";

import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const key = "revant-android-push";
const endpoint = "/api/native/android-token";
const update = "revant:android-state";
function registered() {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof value?.token === "string" && typeof value?.userId === "string")
      return value as { token: string; userId: string };
  } catch {
    /* Device storage unavailable. */
  }
  return null;
}
let activeUser: string | null = null;
async function syncToken(token: string) {
  const userId = activeUser;
  if (!userId) return;
  const body = JSON.stringify({ token, userId });
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) throw new Error("Enregistrement impossible");
  if (activeUser !== userId) {
    await fetch(endpoint, { method: "DELETE", headers: { "Content-Type": "application/json" }, body });
    return;
  }
  localStorage.setItem(key, body);
  window.dispatchEvent(new CustomEvent(update, { detail: true }));
}
export async function stopAndroidPush() {
  const saved = registered();
  activeUser = null;
  if (!saved) return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const detached = await fetch(endpoint, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saved),
    signal: AbortSignal.timeout(4500),
  })
    .then((r) => r.ok)
    .catch(() => false);
  const removed = await PushNotifications.unregister()
    .then(() => true)
    .catch(() => false);
  if (!detached && !removed) throw new Error("Désactivation impossible");
  localStorage.removeItem(key);
}
function isAndroid() {
  return Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("PushNotifications");
}

export function AndroidPushBridge() {
  const router = useRouter();
  useEffect(() => {
    if (!isAndroid()) return;
    let disposed = false;
    const failed = () => window.dispatchEvent(new CustomEvent(update, { detail: false }));
    const listeners = import("@capacitor/push-notifications").then(async ({ PushNotifications: push }) => {
      const handles = await Promise.all([
        push.addListener("registration", ({ value }) => {
          if (!disposed) void syncToken(value).catch(failed);
        }),
        push.addListener("registrationError", failed),
        push.addListener("pushNotificationActionPerformed", ({ notification }) => {
          const path = notification.data?.url;
          if (
            typeof path !== "string" ||
            !path.startsWith("/") ||
            path.startsWith("//") ||
            path.includes("\\")
          )
            return;
          const target = new URL(path, location.origin);
          if (target.origin === location.origin) router.push(target.pathname + target.search + target.hash);
        }),
      ]);
      const saved = registered();
      if (saved && !disposed) {
        void push
          .checkPermissions()
          .then(async ({ receive }) => {
            if (receive === "granted" && !disposed) {
              activeUser = saved.userId;
              await push.register();
            }
          })
          .catch(failed);
      }
      return handles;
    });
    return () => {
      disposed = true;
      void listeners.then((handles) => handles.forEach((handle) => void handle.remove())).catch(() => {});
    };
  }, [router]);
  return null;
}

export default function AndroidNotifications({
  disabled = false,
  onRegistered,
}: {
  disabled?: boolean;
  onRegistered: (value: boolean) => void;
}) {
  const [state, setState] = useState<"web" | "off" | "on" | "pending" | "unsupported">("web");
  useEffect(() => {
    onRegistered(state === "on");
  }, [state, onRegistered]);
  const [notice, setNotice] = useState("");
  const [showLink, setShowLink] = useState(false);
  const webUrl = "https://revant-v2-ui-premium.onrender.com/compte/notifications";
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    let alive = true;
    const status = (e: Event) => {
      const success = Boolean((e as CustomEvent).detail);
      setState(success ? "on" : "off");
      setNotice(success ? "Appareil enregistré." : "Enregistrement impossible. Réessaie.");
    };
    window.addEventListener(update, status);
    void (async () => {
      if (!isAndroid()) return "unsupported";
      const { PushNotifications: push } = await import("@capacitor/push-notifications");
      const [permission, service] = await Promise.all([
        push.checkPermissions(),
        fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(12000) }).then((r) => r.json()),
      ]);
      if (!service.configured) return "unsupported";
      const saved = registered();
      if (permission.receive !== "granted" || !saved || saved.userId !== service.userId) return "off";
      const association = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...saved, checkOnly: true }),
        signal: AbortSignal.timeout(12000),
      });
      if (!association.ok) throw new Error();
      return (await association.json()).registered === true ? "on" : "off";
    })()
      .then((s) => {
        if (alive) setState(s);
      })
      .catch(() => {
        if (alive) setState("unsupported");
      });
    return () => {
      alive = false;
      window.removeEventListener(update, status);
    };
  }, []);
  useEffect(() => {
    if (state !== "pending") return;
    const timer = setTimeout(() => {
      setState("off");
      setNotice("Aucune confirmation reçue. Réessaie.");
    }, 15000);
    return () => clearTimeout(timer);
  }, [state]);
  async function toggle() {
    setState("pending");
    setNotice("");
    try {
      if (state === "on") {
        await stopAndroidPush();
        setState("off");
        return;
      }
      const { PushNotifications: push } = await import("@capacitor/push-notifications");
      const { receive } = await push.requestPermissions();
      if (receive !== "granted") {
        setState("off");
        setNotice("Autorise Revant dans les réglages de notifications Android.");
        return;
      }
      const service = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(12000) }).then(
        (r) => r.json(),
      );
      if (!service.userId || !service.configured) throw new Error();
      await push.createChannel({
        id: "revant_alerts",
        name: "Alertes Revant",
        importance: 4,
        vibration: true,
      });
      await push.createChannel({
        id: "revant_quiet",
        name: "Alertes silencieuses",
        importance: 2,
        vibration: false,
      });
      activeUser = service.userId;
      await push.register();
    } catch {
      setState(state);
      setNotice("Impossible de modifier les notifications. Vérifie ta connexion.");
    }
  }
  if (state === "web") return null;
  if (state === "unsupported")
    return (
      <div className="space-y-3 text-sm">
        <p>
          Cette version de l’application ne peut pas encore recevoir les alertes Android. Tu peux les recevoir
          avec Chrome, même après avoir fermé Revant.
        </p>
        <p>
          Connecte-toi au même compte dans Chrome, puis choisis « Activer sur ce téléphone ». Si l’option
          manque, ouvre le lien dans un onglet Chrome standard.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-xl bg-brand-accent px-4 font-bold text-[var(--brand-accent-contrast)]"
            onClick={async () => {
              try {
                const { Browser } = await import("@capacitor/browser");
                await Browser.open({ url: webUrl });
              } catch {
                setShowLink(true);
              }
            }}
          >
            Ouvrir dans le navigateur
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-brand-border px-4 font-semibold"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(webUrl);
                setNotice("Lien copié. Colle-le dans Chrome.");
              } catch {
                setShowLink(true);
              }
            }}
          >
            Copier le lien
          </button>
        </div>
        {showLink && <p className="select-all break-all">{webUrl}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
    );
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={toggle}
        disabled={state === "pending" || (disabled && state !== "on")}
        className="min-h-11 rounded-full bg-brand-accent px-4 text-sm font-bold text-[var(--brand-accent-contrast)] disabled:opacity-50"
      >
        {state === "pending"
          ? "Enregistrement…"
          : state === "on"
            ? "Désactiver sur ce téléphone"
            : "Activer sur ce téléphone"}
      </button>
      <p role="status" className="mt-2 text-sm">
        {notice}
      </p>
    </div>
  );
}
