"use client";

import { BellRing } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const endpoint = "/api/notifications/self-test";
const pending = "Test enregistré. La réception sur ce téléphone reste à confirmer.";
const shown = "Test affiché par ce navigateur. Vérifie le centre de notifications du téléphone.";

export default function TestAlert({ disabled }: { disabled: boolean }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef<AbortController | null>(null);
  const requested = useRef("");
  const displayed = useRef("");

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "revant-test-shown" || !event.data.id) return;
      // A fast push can arrive before the POST resolves.
      displayed.current = event.data.id;
      if (requested.current === displayed.current) {
        setMessage(shown);
        running.current?.abort();
        setBusy(false);
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      running.current?.abort();
    };
  }, []);

  async function send() {
    if (busy) return;
    running.current?.abort();
    const task = new AbortController();
    running.current = task;
    requested.current = "";
    displayed.current = "";
    setMessage("");
    setBusy(true);
    const timeout = setTimeout(() => {
      task.abort();
      setMessage(requested.current ? pending : "Réponse tardive. Vérifie ton historique avant de réessayer.");
      setBusy(false);
    }, 25000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "X-Revant-Action": "test-push" },
        signal: task.signal,
      });
      if (response.redirected) throw new Error();
      const result = await response.json();
      if (task.signal.aborted) return;
      if (!response.ok || !result.queued) {
        setMessage(result.error || "Test indisponible.");
        return;
      }
      if (!result.id) {
        setMessage(pending);
        return;
      }
      requested.current = result.id;
      if (displayed.current === result.id) {
        setMessage(shown);
        return;
      }
      setMessage("Test enregistré. Vérification de l’envoi…");
      for (const delay of [900, 1700, 3000, 4800, 5200]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (task.signal.aborted) return;
        const status = await fetch(endpoint + "?id=" + encodeURIComponent(result.id), {
          cache: "no-store",
          signal: task.signal,
        });
        if (!status.ok || status.redirected) break;
        const receipt = await status.json();
        if (task.signal.aborted) return;
        if (receipt.message) {
          setMessage(receipt.message);
          return;
        }
      }
      if (!task.signal.aborted) setMessage(pending);
    } catch {
      if (!task.signal.aborted) setMessage(requested.current ? pending : "Vérifie ta connexion et réessaie.");
    } finally {
      clearTimeout(timeout);
      if (!task.signal.aborted) setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        onClick={send}
        disabled={busy || disabled}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-accent text-[var(--brand-accent-contrast)] px-4 text-sm font-bold disabled:opacity-50"
      >
        <BellRing size={17} aria-hidden />
        {busy ? "Vérification…" : "Tester mes alertes"}
      </button>
      <p role="status" aria-live="polite" className="mt-2 text-xs leading-relaxed text-brand-muted">
        {message || "Seuls les appareils enregistrés sur ton compte recevront ce test."}
      </p>
    </div>
  );
}
