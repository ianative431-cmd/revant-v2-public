"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import AccessKeyField from "./AccessKeyField";

type LoginKind = "team" | "marketing" | "owner";

function errorMessage(kind: LoginKind, result?: string) {
  switch (result) {
    case "invalid":
      return kind === "owner"
        ? "Nom, prénom ou clé incorrects. Vérifie tes informations."
        : "Identifiants incorrects ou accès non autorisé. Vérifie tes informations.";
    case "key-required":
      return "Ta session n’est plus valide. Reconnecte-toi pour continuer.";
    case "limit":
      return "Trop de tentatives. Patiente 15 minutes avant de réessayer.";
    case "timeout":
      return "Le serveur tarde à répondre. Essaie d’ouvrir le tableau de bord avant de ressaisir ta clé.";
    default:
      return "Connexion indisponible. Vérifie ton réseau et réessaie.";
  }
}

export default function AdminLoginForm({ kind, initialResult, children }: {
  kind: LoginKind;
  initialResult?: string;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<"ready" | "checking" | "opening">("ready");
  const [error, setError] = useState(initialResult ? errorMessage(kind, initialResult) : "");
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const body = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === "string") body.set(key, value);
    }

    busy.current = true;
    setError("");
    setPhase("checking");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        headers: { Accept: "application/json" },
        body,
        signal: controller.signal,
      });
      const { result } = await response.json();
      if (response.ok && result === "ok") {
        form.reset();
        setPhase("opening");
        window.location.replace("/admin");
        return;
      }
      setError(errorMessage(kind, result));
    } catch {
      setError(errorMessage(kind, controller.signal.aborted ? "timeout" : "unavailable"));
    } finally {
      window.clearTimeout(timer);
    }
    const key = form.elements.namedItem("accessKey");
    if (key instanceof HTMLInputElement) key.value = "";
    busy.current = false;
    setPhase("ready");
  }

  return (
    <>
      <form
        action={kind === "owner" ? "/super-admin-connexion/session" : "/admin-connexion/session"}
        method="post"
        onSubmit={submit}
        className="space-y-4 rounded-3xl border p-6"
      >
        <fieldset className="min-w-0 space-y-4" disabled={phase !== "ready"}>
          {children}
          {/* Clear the key and its visibility on submit, keeping the team member's names. */}
          {kind !== "owner" && <AccessKeyField key={phase} mode={kind} />}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={phase !== "ready"}
          aria-live="polite"
          className="w-full rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-60"
        >
          {phase === "checking"
            ? "Vérification…"
            : phase === "opening"
              ? "Connexion validée. Ouverture…"
              : "Se connecter"}
        </button>
      </form>
      {kind !== "owner" && phase === "ready" && (
        <Link
          href={kind === "marketing" ? "?acces=admin" : "?acces=marketing"}
          prefetch={false}
          className="mt-3 block py-2 text-center text-sm font-semibold"
        >
          {kind === "marketing" ? "Retour à l’accès Administrateur" : "Accès Admin Marketing"}
        </Link>
      )}
      {phase !== "checking" && (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- A session retry must reload the document with fresh cookies.
        <a href="/admin" className="mt-2 block py-3 text-center text-sm underline underline-offset-4">
          {phase === "opening" ? "Ouvrir le tableau de bord" : "Reprendre une session déjà ouverte"}
        </a>
      )}
    </>
  );
}
