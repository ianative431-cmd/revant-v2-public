"use client";

import { useActionState } from "react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationActionState,
} from "@/server/notifications/actions";

const initialState: NotificationActionState = { error: null };

export function MarkNotificationReadButton({ notificationId }: { notificationId: string }) {
  const [state, formAction, pending] = useActionState(markNotificationRead, initialState);
  return <form action={formAction}>
    <input type="hidden" name="notificationId" value={notificationId} />
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center rounded-full px-3 text-xs font-semibold underline underline-offset-4 text-brand-text/70 transition hover:bg-brand-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent disabled:opacity-50">
      {pending ? "Mise à jour…" : "Marquer comme lue"}
    </button>
    {state.error && <p role="alert" className="mt-1 text-xs text-red-700">{state.error}</p>}
  </form>;
}

export function MarkAllNotificationsReadButton() {
  const [state, formAction, pending] = useActionState(markAllNotificationsRead, initialState);
  return <form action={formAction}>
    <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-full border border-brand-border bg-brand-surface px-4 py-2 text-xs font-semibold text-brand-text transition hover:bg-brand-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent disabled:opacity-50">
      {pending ? "Mise à jour…" : "Tout marquer comme lu"}
    </button>
    {state.error && <p role="alert" className="mt-1 text-xs text-red-700">{state.error}</p>}
  </form>;
}
