"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, Info, Megaphone, MessageSquareText, Send, UsersRound } from "lucide-react";
import { sendDirectMessageAction } from "../notifications/actions";
import LocalDrafts from "./LocalDrafts";
import Wave from "../WorkspaceWave";

export default function Broadcast({ initialId, activeCount }: { initialId: string; activeCount: number | null }) {
  const [id, setId] = useState(initialId);
  return <Composer key={id} id={id} activeCount={activeCount} restart={() => setId(crypto.randomUUID())} />;
}

function Composer({ id, activeCount, restart }: { id: string; activeCount: number | null; restart: () => void }) {
  const [result, action, pending] = useActionState(sendDirectMessageAction, { error: null });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("message");
  const [confirmed, setConfirmed] = useState(false);
  const promotion = category === "promotion";
  const audience = promotion ? "Comptes inscrits aux promotions" : "Tous les utilisateurs actifs";
  if (result.success || result.message) return (
    <section className="direct-panel direct-finished" role="status">
      {result.success ? <CheckCircle2 size={32} /> : <Info size={32} />}
      <h2>{result.success ? "Diffusion enregistrée" : "Envoi à vérifier"}</h2>
      <p>{result.message}</p>
      <Link href="/admin/messages?vue=historique">Consulter les envois</Link>
      <button type="button" onClick={restart}>Nouveau message</button>
    </section>
  );

  return (
    <>
    <LocalDrafts disabled={pending} onChoose={draft => {
      if ((title || body) && !window.confirm("Remplacer le message en cours par ce brouillon ?")) return false;
      setConfirmed(false);
      setTitle(draft.title);
      setBody(draft.body);
      setCategory(draft.category);
      return true;
    }} />
    <form action={action} className="direct-form">
      <input type="hidden" name="requestId" value={id} />
      <fieldset className="direct-panel" disabled={pending} onChange={() => setConfirmed(false)}>
        <h2>Nouveau message</h2>
        <p>Chaque personne reçoit sa propre copie dans Messages.</p>
        <fieldset className="direct-kind">
          <legend>Type de message</legend>
          {[
            { value: "message", label: "Information", icon: MessageSquareText },
            { value: "promotion", label: "Promotion", icon: Megaphone },
          ].map(({ value, label, icon: Icon }) => (
            <label key={value}>
              <input type="radio" name="category" value={value} checked={category === value}
                onChange={() => setCategory(value)} />
              <Icon size={17} aria-hidden />{label}
            </label>
          ))}
        </fieldset>
        <p>{promotion
          ? "Seuls les utilisateurs ayant accepté les offres commerciales recevront ce message."
          : "Pour les annonces de service. Choisis Promotion pour les offres commerciales."}</p>
        <label className="direct-field">
          Objet <small>{title.length} / 90</small>
          <input name="title" type="text" required minLength={3} maxLength={90} value={title}
            onChange={event => setTitle(event.target.value)} placeholder="Ex. Nouveaux horaires du support" />
        </label>
        <label className="direct-field">
          Message <small>{body.length} / 360</small>
          <textarea name="body" rows={7} required minLength={3} maxLength={360} value={body}
            onChange={event => setBody(event.target.value)} placeholder="Écris ton message ici…" />
        </label>
      </fieldset>
      <aside className="direct-panel">
        <div className="direct-banner"><Wave /><span>Aperçu</span></div>
        <div className="direct-preview">
          <strong>Équipe Revant <BadgeCheck size={17} /></strong>
          <b>{title || "Objet du message"}</b>
          <p>{body || "Ton message apparaîtra ici."}</p>
        </div>
        <div className="direct-audience">
          <UsersRound size={20} />
          <div><strong>{audience}</strong>
            {!promotion && activeCount !== null && <small>{activeCount.toLocaleString("fr-FR")} compte{activeCount > 1 ? "s" : ""} au chargement</small>}
          </div>
        </div>
        <label className="direct-confirm">
          <input type="checkbox" name="confirmDispatch" value="yes" checked={confirmed} required
            disabled={pending} onChange={event => setConfirmed(event.target.checked)} />
          <span>J’ai relu le message et je confirme l’envoi {promotion ? "aux abonnés aux promotions" : "à tous les utilisateurs actifs"}.</span>
        </label>
        <button type="submit" disabled={pending || !confirmed || title.trim().length < 3 || body.trim().length < 3}>
          <Send size={17} />{pending ? "Envoi en cours…" : "Envoyer le message"}
        </button>
        {result.error && <p role="alert">{result.error}</p>}
      </aside>
    </form>
    </>
  );
}
