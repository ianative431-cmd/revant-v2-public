"use client";

import { useActionState } from "react";
import { LogOut, MonitorCheck } from "lucide-react";
import { endTeamSessions } from "./actions";

export type SessionGroup = { identity: string; name: string; count: number; latest: string };

export default function TeamSessions({ groups, unavailable }: { groups: SessionGroup[]; unavailable: boolean }) {
  const [state, action, pending] = useActionState(endTeamSessions, {});
  return (
    <section className="team-sessions">
      <h2><MonitorCheck size={21} /> Sessions de l’équipe</h2>
      <p>Accès par clé encore valides. Fermer les sessions oblige ce compte à se reconnecter à sa prochaine requête administrative.</p>
      {unavailable ? <p role="alert">Liste des sessions indisponible. Réessaie dans un instant.</p>
        : !groups.length ? <p>Aucune session d’équipe active.</p>
        : groups.map(group => (
          <details key={group.identity}>
            <summary>
              <span><strong>{group.name}</strong>
                <small>Dernière connexion le {group.latest} · Niamey</small>
              </span>
              <span>{group.count} session{group.count > 1 ? "s" : ""}</span>
            </summary>
            <form action={action}>
              <input type="hidden" name="identityId" value={group.identity} />
              <label>
                <input type="checkbox" name="confirm" value="yes" required disabled={pending} />
                Fermer toutes les sessions de {group.name} et conserver sa clé.
              </label>
              <button disabled={pending} type="submit"><LogOut size={16} />{pending ? "Fermeture…" : "Fermer les sessions"}</button>
            </form>
          </details>
        ))}
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </section>
  );
}
