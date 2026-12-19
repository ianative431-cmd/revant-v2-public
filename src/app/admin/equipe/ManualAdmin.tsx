"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  ArrowUpRight,
  UserRoundPlus,
  UsersRound,
  KeyRound,
  Layers3,
  Wallet,
  Megaphone,
  Headphones,
  Boxes,
  Check,
} from "lucide-react";
import { manageManualAdmin, manageOwnMember, manageSupervisedMember } from "@/server/admin/manual-actions";
import { DELEGABLE, PROFILES, profileKeys, workspacePages } from "@/content/admin/workspace";

type Account = {
  user_id: string;
  username: string;
  active: boolean;
  roles: string[];
  manual?: boolean;
  exceptions?: { key: string; granted: boolean }[];
};
type Team = { id: string; allowed: string[]; supervised: boolean };
const icons = [Layers3, Wallet, Megaphone, Headphones, Boxes];
export default function ManualAdmin({ accounts, team }: { accounts: Account[]; team?: Team }) {
  const [target, setTarget] = useState("");
  const selected = accounts.find((a) => a.user_id === target);
  return (
    <section id="administrateurs" className="studio-panel manual-access rv-desk">
      <div className="studio-row">
        <h2 className="flex items-center gap-2">
          <UsersRound size={21} />
          {team ? "Membres de l’équipe" : "Administrateurs"}
        </h2>
        <a href="https://revant-admin-private.onrender.com/admin-connexion" className="studio-gear">
          Page de connexion <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="rv-picker">
        <select
          aria-label={team ? "Membre de l’équipe" : "Compte administrateur"}
          value={selected?.user_id ?? ""}
          onChange={(e) => setTarget(e.target.value)}
        >
          <option value="">{team ? "Ajouter un membre" : "Créer un administrateur"}</option>
          {accounts.map((a) => (
            <option key={a.user_id} value={a.user_id}>
              {a.username} · {a.active ? "Actif" : team ? "Suspendu" : "Révoqué"}
            </option>
          ))}
        </select>
        {selected && (
          <button className="rv-quiet" onClick={() => setTarget("")}>
            <UserRoundPlus size={16} /> Ajouter
          </button>
        )}
      </div>
      <Editor
        key={(selected?.user_id ?? "new") + "-" + selected?.active + "-" + selected?.roles.join("-")}
        selected={selected}
        team={team}
      />
    </section>
  );
}
function Editor({ selected, team }: { selected?: Account; team?: Team }) {
  const [message, action, pending] = useActionState(
    !team ? manageManualAdmin : team.supervised ? manageSupervisedMember : manageOwnMember,
    "",
  );
  const [roles, setRoles] = useState(selected?.roles ?? []);
  const [changed, setChanged] = useState(false);
  const keys = team ? roles : profileKeys(roles);
  if (!team && !changed && selected?.active)
    for (const e of selected.exceptions ?? []) {
      if (e.granted && !keys.includes(e.key)) keys.push(e.key);
      if (!e.granted && keys.includes(e.key)) keys.splice(keys.indexOf(e.key), 1);
    }
  const pages = workspacePages(keys, team ? "associate" : "admin");
  const toggle = (id: string) => {
    setChanged(true);
    setRoles((prev) => (prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id]));
  };
  const fields = (
    <>
      <input type="hidden" name="target" value={selected?.user_id ?? ""} />
      {team && <input type="hidden" name="owner" value={team.id} />}
    </>
  );
  const keyField = (
    <label>
      Clé d’accès personnalisée
      <input
        name="accessKey"
        type="password"
        required
        minLength={24}
        maxLength={128}
        autoComplete="new-password"
      />
      <small>De 24 à 128 caractères. La clé ne sera plus affichée après l’enregistrement.</small>
    </label>
  );
  const restore = selected && !team && !selected.active;
  return (
    <>
      {selected?.active && !team && keys.includes("team.manage") && (
        <Link className="rv-quiet" href={"/admin/mon-equipe?responsable=" + selected.user_id}>
          <UsersRound size={16} />
          Gérer l’équipe de {selected.username}
          <ArrowUpRight size={15} />
        </Link>
      )}
      <form
        action={action}
        className="grid gap-4"
        onSubmit={(e) => {
          if (
            !team &&
            selected?.active &&
            !window.confirm(
              "Appliquer ces rôles, remplacer les exceptions individuelles et fermer les sessions de cette équipe ? Les droits retirés ne seront plus délégués.",
            )
          )
            e.preventDefault();
        }}
      >
        {fields}
        {!selected && (
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["lastName", "Nom"],
              ["firstName", "Prénom"],
            ].map(([name, label]) => (
              <label key={name}>
                {label}
                <input name={name} minLength={2} maxLength={55} autoComplete="off" required />
              </label>
            ))}
          </div>
        )}
        <fieldset className="rv-options">
          <legend>{team ? "Droits de ce membre" : "Rôles cumulables"}</legend>
          {team
            ? DELEGABLE.filter(([id]) => team.allowed.includes(id)).map(([id, label]) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    name="permissions"
                    value={id}
                    checked={roles.includes(id)}
                    onChange={() => toggle(id)}
                  />
                  {label}
                </label>
              ))
            : PROFILES.map(({ id, name, summary }, i) => {
                const Icon = icons[i];
                return (
                  <label key={id}>
                    <input
                      type="checkbox"
                      name="workspaceRoles"
                      value={id}
                      checked={roles.includes(id)}
                      onChange={() => toggle(id)}
                    />
                    <Icon size={19} />
                    <span>
                      {name}
                      <small>{summary}</small>
                    </span>
                  </label>
                );
              })}
        </fieldset>
        <div className="rv-unlocked" aria-live="polite">
          <strong>
            {roles.length
              ? pages.length + " pages accessibles"
              : "Choisis les accès pour voir les pages disponibles"}
          </strong>
          {roles.length > 0 && (
            <div>
              {pages.map((page) => (
                <span key={page.href}>
                  <Check size={13} />
                  {page.label}
                </span>
              ))}
            </div>
          )}
          <small>
            {team
              ? "Les accès financiers et la gestion d’équipe restent réservés aux responsables habilités."
              : "Les retraits restent bloqués. Les nouveaux rôles remplacent les exceptions individuelles."}
          </small>
        </div>
        {(!selected || restore) && keyField}
        <button
          className="studio-action gap-2"
          disabled={pending || !roles.length || (!team && selected?.active && !changed)}
          name="operation"
          value={!selected ? "create" : restore ? "rotate" : team ? "update" : "roles"}
        >
          {pending
            ? "Enregistrement…"
            : !selected
              ? team
                ? "Ajouter le membre"
                : "Enregistrer l’administrateur"
              : restore
                ? "Réactiver avec cette clé"
                : team
                  ? selected.active
                    ? "Enregistrer les droits"
                    : "Réactiver avec ces droits"
                  : "Enregistrer les rôles"}
        </button>
      </form>
      {selected?.active && selected.manual !== false && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-semibold">Remplacer la clé</summary>
          <form action={action} className="grid gap-3">
            {fields}
            {keyField}
            <button className="rv-quiet" name="operation" value="rotate" disabled={pending}>
              <KeyRound size={16} />
              Remplacer la clé et fermer les sessions
            </button>
          </form>
        </details>
      )}
      {selected && (team || selected.active) && (
        <form
          action={action}
          className="flex flex-wrap gap-4"
          onSubmit={(e) => {
            if (!window.confirm("Confirmer la modification de l’accès de " + selected.username + " ?"))
              e.preventDefault();
          }}
        >
          {fields}
          {team && selected.active && (
            <button name="operation" value="suspend" disabled={pending}>
              Suspendre l’accès
            </button>
          )}
          <button
            className="text-sm underline"
            name="operation"
            value={team ? "remove" : "revoke"}
            disabled={pending}
          >
            {team ? "Retirer de l’équipe" : "Révoquer l’accès"}
          </button>
        </form>
      )}
      <strong role="status" className="text-sm">
        {message}
      </strong>
    </>
  );
}
