"use client";
import "./access.css";
import Wave from "../WorkspaceWave";
import Link from "next/link";
import AccessKeyField from "@/components/auth/AccessKeyField";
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
  Check, ChevronDown, Crown, Link2, LockKeyhole, PanelsTopLeft, ShieldCheck,
  UserRound, CircleCheck, CircleAlert, LoaderCircle, Save, ListChecks,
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
const loginUrl = "https://revant-admin-private.onrender.com/admin-connexion";
export function AdminLink() {
  const [state, set] = useState<"idle" | "copied" | "manual">("idle");
  return (
    <div className="access-link">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(loginUrl);
            set("copied");
            window.setTimeout(() => set("idle"), 2500);
          } catch {
            set("manual");
          }
        }}
      >
        {state === "copied" ? <Check size={16} /> : <Link2 size={17} />}
        <span aria-live="polite">{state === "copied" ? "Lien copié" : "Copier le lien de connexion"}</span>
      </button>
      <a href={loginUrl} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir la page de connexion Admin">
        <ArrowUpRight size={16} />
      </a>
      {state === "manual" && (
        <input readOnly aria-label="Lien de connexion à copier" onFocus={(e) => e.target.select()} value={loginUrl} />
      )}
    </div>
  );
}
const storageKey = "revant-role-models-v1";
type Model = { name: string; roles: string[] };
function RoleModels({ roles, apply }: { roles: string[]; apply: (roles: string[]) => void }) {
  const [models, setModels] = useState<Model[]>([]);
  const [name, setName] = useState("");
  const [notice, notify] = useState("");
  function persist(next: Model[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setModels(next);
      setName("");
      notify("Modèles enregistrés sur cet appareil.");
    } catch {
      notify("Stockage indisponible sur cet appareil.");
    }
  }
  return (
    <details
      className="access-models"
      onToggle={(e) => {
        if (!e.currentTarget.open) return;
        try {
          const entries = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
          if (Array.isArray(entries))
            setModels(
              entries.filter(
                (m) => typeof m?.name === "string" && Array.isArray(m.roles) && profileKeys(m.roles).length,
              ),
            );
        } catch {
          notify("Impossible de charger les modèles.");
        }
      }}
    >
      <summary><ListChecks size={17} /> Modèles de rôles <ChevronDown size={16} /></summary>
      <p className="my-3 text-sm">
        Coche les rôles ci-dessus, puis nomme cette combinaison. Les modèles restent sur cet appareil. Vérifie
        les pages avant de valider les droits du compte.
      </p>
      <div className="grid gap-2">
        {models.map((m) => (
          <div key={m.name} className="rv-row">
            <button
              type="button"
              className="rv-quiet"
              onClick={() => {
                apply(m.roles);
                notify("Modèle appliqué à la sélection.");
              }}
            >
              {m.name}
            </button>
            <button
              type="button"
              aria-label={"Supprimer le modèle " + m.name}
              onClick={() => persist(models.filter((x) => x !== m))}
            >
              Supprimer
            </button>
          </div>
        ))}
        <label>
          Nom du modèle
          <input value={name} maxLength={48} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          type="button"
          className="rv-quiet"
          disabled={!roles.length || !name.trim()}
          onClick={() => {
            if (models.some((m) => m.name.toLowerCase() === name.trim().toLowerCase())) {
              notify("Ce nom existe déjà.");
              return;
            }
            persist([...models, { name: name.trim(), roles }]);
          }}
        >
          Enregistrer le modèle
        </button>
        <span role="status">{notice}</span>
      </div>
    </details>
  );
}
const icons: Record<string, typeof Layers3> = {
  operations: Layers3, finance: Wallet, communication: Megaphone, support: Headphones, catalogue: Boxes,
};

export default function ManualAdmin({
  accounts, team, initialTarget = "",
}: { accounts: Account[]; team?: Team; initialTarget?: string }) {
  const [target, setTarget] = useState(initialTarget);
  const selected = accounts.find((a) => a.user_id === target);
  return (
    <section id="administrateurs" className="access-editor">
      {team && <div className="access-top"><h2>Membres de l’équipe</h2><AdminLink /></div>}
      <Editor
        key={selected?.user_id ?? "new"}
        selected={selected}
        team={team}
        accounts={accounts}
        choose={setTarget}
      />
    </section>
  );
}

function Editor({ selected, team, accounts, choose }: {
  selected?: Account;
  team?: Team;
  accounts: Account[];
  choose: (id: string) => void;
}) {
  const [roles, setRoles] = useState(selected?.roles ?? []);
  const [changed, setChanged] = useState(false);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; error: boolean; operation: string }>();
  const save = !team ? manageManualAdmin : team.supervised ? manageSupervisedMember : manageOwnMember;
  const [, action, pending] = useActionState(async (_: null, form: FormData) => {
    const result = await save("", form);
    const error = typeof result === "string";
    const operation = error ? String(form.get("operation")) : result.operation;
    setFeedback({ message: error ? result : result.message, error, operation });
    if (!error && operation !== "rotate") {
      if (operation === "create") {
        setFirst("");
        setLast("");
        setRoles([]);
      }
      setChanged(false);
    }
    return null;
  }, null);

  const keys = team ? roles : profileKeys(roles);
  if (!team && !changed && selected?.active)
    for (const e of selected.exceptions ?? []) {
      if (e.granted && !keys.includes(e.key)) keys.push(e.key);
      if (!e.granted && keys.includes(e.key)) keys.splice(keys.indexOf(e.key), 1);
    }
  const pages = roles.length ? workspacePages(keys, team ? "associate" : "admin", true, roles) : [];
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
    <div className="access-secret">
      <AccessKeyField mode="create" />
      <p>Choisis une clé unique et conserve-la avant de valider. Elle ne sera plus visible ensuite.</p>
    </div>
  );
  const restore = selected && !team && !selected.active;
  const operation = !selected ? "create" : restore ? "rotate" : team ? "update" : "roles";
  const name = selected?.username ?? [first.trim(), last.trim()].filter(Boolean).join(" ");
  const initials = name.split(/[ ·]+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const title = selected ? "Modifier l’accès" : team ? "Nouveau membre" : "Nouvel administrateur";
  const notice = feedback && !pending && (
    <div className="access-notice" role={feedback.error ? "alert" : "status"}>
      {feedback.error ? <CircleAlert size={17} /> : <CircleCheck size={17} />}
      {feedback.message}
    </div>
  );

  return (
    <>
      <form
        className="access-grid"
        action={action}
        onChange={() => setFeedback(undefined)}
        onSubmit={(e) => {
          if (
            !team && selected?.active &&
            !window.confirm(
              "Appliquer ces rôles, remplacer les exceptions individuelles et fermer les sessions de cette équipe ? Les droits retirés ne seront plus délégués.",
            )
          ) e.preventDefault();
        }}
      >
        {fields}
        <fieldset disabled={pending} className="access-panel access-main">
          <div className="access-heading">
            <h2>{title}</h2>
            {accounts.length > 0 && (
              <div className="access-picker">
                <UsersRound size={16} />
                <select
                  aria-label={team ? "Membre de l’équipe" : "Compte administrateur"}
                  value={selected?.user_id ?? ""}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">{selected ? "Ajouter un compte" : "Compte existant"}</option>
                  {accounts.map((a) => (
                    <option key={a.user_id} value={a.user_id}>
                      {a.username} · {a.active ? "Actif" : team ? "Suspendu" : "Révoqué"}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </div>
            )}
          </div>
          {!selected ? (
            <div className="access-names">
              <label>Prénom
                <input name="firstName" minLength={2} maxLength={55} autoComplete="off" required
                  placeholder="Ex. Aïcha" value={first} onChange={e => setFirst(e.target.value)} />
              </label>
              <label>Nom
                <input name="lastName" minLength={2} maxLength={55} autoComplete="off" required
                  placeholder="Ex. Diallo" value={last} onChange={e => setLast(e.target.value)} />
              </label>
            </div>
          ) : (
            <div className="access-existing">
              <button type="button" onClick={() => choose("")}><UserRoundPlus size={16} />{team ? "Nouveau membre" : "Nouvel administrateur"}</button>
              {selected.active && !team && keys.includes("team.manage") && (
                <Link href={"/admin/mon-equipe?responsable=" + selected.user_id}>
                  Gérer son équipe <ArrowUpRight size={15} />
                </Link>
              )}
            </div>
          )}
          {(!selected || restore) && keyField}
          <fieldset className="access-roles">
            <legend>{team ? "Permissions du membre" : "Rôles et permissions"}</legend>
            <p>{team ? "Choisis les droits à déléguer." : "Sélectionne un ou plusieurs rôles."}</p>
            {(team
              ? DELEGABLE.filter(([id]) => team.allowed.includes(id)).map(([id, label]) => ({ id, name: label, summary: "" }))
              : PROFILES
            ).map(({ id, name, summary }) => {
              const Icon = icons[id] ?? ShieldCheck;
              return (
                <label key={id} data-role={id}>
                  <input
                    type="checkbox"
                    name={team ? "permissions" : "workspaceRoles"}
                    value={id}
                    checked={roles.includes(id)}
                    onChange={() => toggle(id)}
                  />
                  <span className="access-symbol"><Icon size={19} /></span>
                  <span>{name}{summary && <small>{summary}</small>}</span>
                  <span className="access-check"><Check size={14} strokeWidth={3} /></span>
                </label>
              );
            })}
          </fieldset>
          {!team && (
            <RoleModels
              roles={roles}
              apply={(ids) => {
                setRoles(ids);
                setChanged(true);
                setFeedback(undefined);
              }}
            />
          )}
        </fieldset>

        <div className="access-aside">
          <aside className="access-panel" aria-label="Aperçu de l’accès">
            <div className="access-pass">
              <Wave />
              <div className="access-brand"><i>R</i> Revant <span>Aperçu</span></div>
              <div className="access-user">
                <div aria-hidden="true">{initials || <UserRound size={24} />}</div>
                <div>
                  <strong>{name || "Prénom Nom"}</strong>
                  <span><ShieldCheck size={15} />{team ? "Membre de l’équipe" : "Administrateur"}</span>
                </div>
              </div>
            </div>
            <div className="access-summary">
              <h3>Résumé des accès</h3>
              <div className="access-count" aria-live="polite">
                <Layers3 size={16} />{team ? "Permissions" : "Rôles"}<b>{roles.length}</b>
              </div>
              {roles.length > 0 && !team && (
                <ul className="access-tags">
                  {PROFILES.filter(p => roles.includes(p.id)).map(p => <li key={p.id}>{p.name}</li>)}
                </ul>
              )}
              <details className="access-pages" key={pages.length ? "granted" : "empty"}>
                <summary className="access-count">
                  <PanelsTopLeft size={16} />Pages accessibles <b>{pages.length}</b><ChevronDown size={14} />
                </summary>
                <ul>
                  {pages.length ? pages.map(page => (
                    <li key={page.href}><Check size={14} />{page.label}</li>
                  )) : <li>Choisis les accès pour afficher les pages.</li>}
                </ul>
              </details>
              <div className="access-lock"><LockKeyhole size={16} />
                {team ? "Finances et gestion d’équipe réservées aux responsables." : "Retraits bloqués"}
              </div>
              {selected?.active && !team && <p>Enregistrer de nouveaux rôles remplace les exceptions individuelles.</p>}
              <button
                className="access-submit"
                type="submit"
                disabled={pending || !roles.length || (!team && selected?.active && !changed)}
                name="operation" value={operation}
              >
                {pending ? <LoaderCircle size={18} className="animate-spin" /> : selected ? <Save size={18} /> : <UserRoundPlus size={18} />}
                {pending ? "Enregistrement…" : !selected
                  ? team ? "Ajouter le membre" : "Créer l’administrateur"
                  : restore ? "Réactiver avec cette clé"
                  : team ? selected.active ? "Enregistrer les droits" : "Réactiver avec ces droits"
                  : "Enregistrer les rôles"}
              </button>
              {(!selected || feedback?.operation === operation) && notice}
            </div>
          </aside>
          {!team && (
            <Link className="access-owner" href="/admin/equipe?vue=equipe" prefetch={false}>
              <Crown size={19} />
              <span><strong>Super Admin</strong>Compte unique et protégé</span>
              <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      </form>
      {selected && (team || selected.active) && (
        <section className="access-panel access-controls">
          <h3>Sécurité du compte</h3>
          {selected.active && selected.manual !== false && (
            <details>
              <summary><KeyRound size={16} /> Remplacer la clé <ChevronDown size={16} /></summary>
              <form action={action}>
                {fields}
                {keyField}
                <button className="access-submit" name="operation" value="rotate" disabled={pending}>
                  Remplacer la clé et fermer les sessions
                </button>
              </form>
            </details>
          )}
          <form
            action={action}
            className="access-revoke"
            onSubmit={(e) => {
              if (!window.confirm("Confirmer la modification de l’accès de " + selected.username + " ?"))
                e.preventDefault();
            }}
          >
            {fields}
            {team && selected.active && (
              <button name="operation" value="suspend" disabled={pending}>Suspendre l’accès</button>
            )}
            <button name="operation" value={team ? "remove" : "revoke"} disabled={pending}>
              {team ? "Retirer de l’équipe" : "Révoquer l’accès"}
            </button>
          </form>
        </section>
      )}
      {selected && feedback?.operation !== operation && notice}
    </>
  );
}
