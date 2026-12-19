"use client";
import { useActionState, useState } from "react";
import { sendContact } from "@/server/support/contact-actions";
export default function ContactForm({ id = null }: { id?: string | null }) {
  const [result, action, saving] = useActionState(sendContact.bind(null, id), "");
  const [body, setBody] = useState("");
  if (result === "ok")
    return (
      <p role="status">
        {id ? "Réponse envoyée." : "Message envoyé. Retrouve la réponse dans tes notifications."}
      </p>
    );
  return (
    <form action={action} className="grid gap-4">
      <label className="grid gap-2 text-sm font-semibold">
        {id ? "Ta réponse" : "Ton message"}
        <textarea
          className="w-full rounded-xl border border-brand-border bg-brand-bg p-4 text-base font-normal"
          name="body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={5}
          required
          maxLength={1500}
          placeholder="N’indique aucun mot de passe ni code privé."
        />
      </label>
      {result && <p role="alert">{result}</p>}
      <button
        disabled={saving}
        className="sa-primary-button min-h-12 rounded-xl bg-brand-accent px-4 text-sm font-bold text-white"
      >
        {saving ? "Envoi…" : id ? "Envoyer la réponse" : "Envoyer à Revant"}
      </button>
    </form>
  );
}
