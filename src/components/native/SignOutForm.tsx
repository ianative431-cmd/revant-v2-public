"use client";

import {stopAndroidPush} from "./AndroidNotifications";

type Props = {
  action: () => Promise<void>;
  className?: string;
  children?: React.ReactNode;
};

export default function SignOutForm({ action, className, children }: Props) {
  async function handleSignOut() {
    const liveActivities = window.__revantLiveActivityTokens ?? [];
    const uniqueActivities = new Map(
      liveActivities
        .filter((item) => item.activityId && item.orderReference)
        .map((item) => [item.activityId as string, item])
    );

    for (const activity of uniqueActivities.values()) {
      window.RevantNative?.endDeliveryActivity?.({
        orderReference: activity.orderReference as string,
      });
    }

    const cleanupRequests: Promise<unknown>[] = [stopAndroidPush().catch(()=>null)];
    const deviceToken = window.__revantAPNSToken;
    if (deviceToken) {
      cleanupRequests.push(fetch("/api/native/push-token", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: deviceToken }),
      }).catch(() => null));
    }

    for (const activity of uniqueActivities.values()) {
      cleanupRequests.push(fetch("/api/native/live-activity-token", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activityId: activity.activityId }),
      }).catch(() => null));
    }

    if ("serviceWorker" in navigator && "PushManager" in window) {
      cleanupRequests.push((async () => {
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          if(!registration)return;
          const subscription = await registration.pushManager.getSubscription();
          if (subscription) {
            await fetch("/api/notifications/subscription", {
              method: "DELETE",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: subscription.endpoint }),
            }).catch(() => null);
            await subscription.unsubscribe();
          }
        } catch {
          // Local unsubscribe is best-effort; stale endpoints are removed after provider expiry.
        }
      })());
    }

    await Promise.all(cleanupRequests);
    try { await caches.delete("revant-private-notifications-v1"); } catch { /* Continue sign-out. */ }
    try { localStorage.removeItem("revant-offline-notifications-user"); } catch { /* Continue sign-out. */ }
    window.__revantAPNSToken = undefined;
    window.__revantLiveActivityTokens = [];
    await action();
  }

  return (
    <form action={handleSignOut}>
      <button
        type="submit"
        className={className ?? "w-full rounded-full border border-brand-accent py-3 text-sm font-medium"}
      >
        {children ?? "Se déconnecter"}
      </button>
    </form>
  );
}
