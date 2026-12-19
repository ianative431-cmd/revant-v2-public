import {
  ArrowUpRight,
  ChevronRight,
  Settings2,
  Layers3,
  UsersRound,
  ChartSpline,
  Box,
  Wallet,
  Headset,
  Megaphone,
} from "lucide-react";
import { measureQuery } from "@/server/admin/query-timing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserPermissions, getCurrentUserRole, requireAdmin } from "@/server/auth/roles";
import { hasAdminAccessIdentity } from "@/server/auth/admin-access";
import { workspacePages, PROFILES } from "@/content/admin/workspace";
import Link from "../CoreNavLink";
import ActivityPanel from "./ActivityPanel";
import { METRICS, daysInRange, type Counts } from "./series";
import { redirect } from "next/navigation";

type Country = { code: string; profiles: number; shops: number };
type Result = {
  days: Record<string, Counts>;
  countries: Country[];
  currencies: { currency: string; transactions: number; amount: number }[];
};
import Wave from "../WorkspaceWave";
const shortcuts = [
  ["/admin/analytics", ChartSpline],
  ["/admin/finance", Wallet],
  ["/admin/promotions", Megaphone],
  ["/admin/commandes", Layers3],
  ["/admin/produits", Box],
  ["/admin/mon-equipe", UsersRound],
  ["/admin/support", Headset],
  ["/admin/boutiques", Box],
  ["/admin/utilisateurs", UsersRound],
] as const;
export default async function Workspace({
  from,
  to,
  range,
  home = false,
}: {
  from: Date;
  to: Date;
  range: string;
  home?: boolean;
}) {
  const user = await requireAdmin();
  const db = createSupabaseAdminClient();
  const [keys, role, bound] = await Promise.all([
    getCurrentUserPermissions(),
    getCurrentUserRole(),
    hasAdminAccessIdentity(user.id),
  ]);
  const available = workspacePages(keys, role, bound);
  const metrics = METRICS.filter((m) => keys.includes(m.key)).map((m) => m.id);
  if (!metrics.length && !home) redirect("/admin");
  const rpc = db.rpc.bind(db) as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: Result | null; error: unknown }>;
  const access = db as unknown as {
    from: (table: string) => {
      select: (fields: string) => {
        eq: (
          field: string,
          value: string,
        ) => { maybeSingle: () => Promise<{ data: { workspace_roles: string[] | null } | null }> };
      };
    };
  };
  const [activity, identity] = await Promise.all([
    metrics.length
      ? measureQuery(
          rpc("workspace_activity", { p_from: from.toISOString(), p_to: to.toISOString(), p_keys: keys }),
        )
      : null,
    bound
      ? access.from("admin_access_identities").select("workspace_roles").eq("user_id", user.id).maybeSingle()
      : null,
  ]);
  const timing = activity?.duration ?? 0;
  const result = activity?.result.data;
  const roles = identity?.data?.workspace_roles ?? (role === "admin" ? ["operations"] : []);
  const names = PROFILES.filter((p) => roles.includes(p.id)).map((p) => p.name);
  const title = String(user.user_metadata?.first_name || user.user_metadata?.display_name || "").trim();
  const startDay = from.toISOString().slice(0, 10),
    endDay = new Date(to.getTime() - 1).toISOString().slice(0, 10);
  const links = shortcuts.filter(([href]) => available.some((item) => item.href === href)).slice(0, 6);
  const region = new Intl.DisplayNames(["fr"], { type: "region" });
  const days = result ? daysInRange(from, to, result.days) : [];
  return (
    <div className="rv-workspace">
      <header className="rv-banner">
        <Wave />
        <div>
          <small>REVANT　 /　 {home ? "MON ESPACE" : "ANALYSES"}</small>
          <h1>{home ? (title ? "Bonjour, " + title : "Mon espace") : "Performance"}</h1>
          <div>
            {(names.length ? names : [role === "associate" ? "Équipe" : "Administration"]).map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </div>
        <Link className="rv-personal" href="/admin/apparence" aria-label="Personnaliser mon espace">
          <Settings2 size={17} />
          Apparence
        </Link>
      </header>
      {home && links.length > 0 && (
        <nav aria-label="Accès rapides" className="rv-shortcuts">
          {links.map(([href, Icon]) => (
            <Link key={href} href={href}>
              <Icon size={19} />
              <b>{available.find((i) => i.href === href)?.label}</b>
              <ArrowUpRight size={14} />
            </Link>
          ))}
        </nav>
      )}
      {metrics.length > 0 ? (
        <>
          <div className="rv-title">
            <div>
              <small>{home ? "7 DERNIERS JOURS" : "ACTIVITÉ"}</small>
              <h2>{home ? "Vue d’ensemble" : "Évolution de l’activité"}</h2>
            </div>
            {home ? (
              <Link className="rv-quiet" href="/admin/analytics">
                Toutes les analyses
                <ChevronRight size={16} />
              </Link>
            ) : (
              <div className="rv-periods">
                {["7d", "30d", "90d", "365d"].map((r) => (
                  <Link
                    key={r}
                    aria-current={r === range ? "page" : undefined}
                    href={"/admin/analytics?range=" + r}
                  >
                    {r === "365d" ? "1 an" : r.slice(0, -1) + " j"}
                  </Link>
                ))}
                <details open={range === "custom"}>
                  <summary>Dates</summary>
                  <form action="/admin/analytics" method="get" key={startDay + endDay}>
                    <input name="range" type="hidden" value="custom" />
                    <label>
                      Du
                      <input type="date" name="from" required defaultValue={startDay} />
                    </label>
                    <label>
                      Au
                      <input type="date" name="to" required defaultValue={endDay} />
                    </label>
                    <button className="rv-quiet">Appliquer</button>
                  </form>
                </details>
              </div>
            )}
          </div>
          {result ? (
            <>
              <ActivityPanel
                key={startDay + endDay}
                data={days}
                previous={result.days.previous ?? {}}
                metrics={metrics}
                duration={timing}
              />
              {!home && keys.includes("finance.view") && (
                <section className="rv-card rv-money">
                  <small>FINANCE</small>
                  <h2>Encaissements par devise</h2>
                  {result.currencies.length === 0 ? (
                    <p className="rv-note">Aucun paiement réglé pour cette période.</p>
                  ) : (
                    result.currencies.map(({ currency, transactions, amount }) => (
                      <div className="rv-timing" key={currency}>
                        <Wallet size={17} />
                        <strong>
                          {Number(amount).toLocaleString("fr-FR")} {currency}
                        </strong>
                        <span>
                          {transactions.toLocaleString("fr-FR")} paiement{transactions > 1 ? "s" : ""}
                        </span>
                        <span>
                          Moyenne de{" "}
                          {(amount / transactions).toLocaleString("fr-FR", { maximumFractionDigits: 2 })}{" "}
                          {currency}
                        </span>
                      </div>
                    ))
                  )}
                </section>
              )}
              {!home && result.countries.length > 0 && (
                <section className="rv-card rv-regions">
                  <small>GÉOGRAPHIE</small>
                  <h2>Créations par pays</h2>
                  {result.countries.map((c) => (
                    <div key={c.code}>
                      <strong>{/^[A-Z]{2}$/.test(c.code) ? region.of(c.code) : c.code}</strong>
                      <meter
                        aria-label={c.code}
                        max={Math.max(1, ...result.countries.map((r) => r.profiles + r.shops))}
                        value={c.profiles + c.shops}
                      />
                      <span>
                        {metrics.includes("users") && c.profiles + " profils　"}
                        {metrics.includes("shops") && c.shops + " boutiques"}
                      </span>
                    </div>
                  ))}
                </section>
              )}
              <p className="rv-note">
                Données du {startDay} au {endDay} en UTC. Les variations comparent deux périodes de même
                durée.
              </p>
            </>
          ) : (
            <p role="status" className="rv-card">
              Les données sont temporairement indisponibles.{" "}
              <Link href={home ? "/admin" : "/admin/analytics"}>Réessayer</Link>
            </p>
          )}
        </>
      ) : (
        <p className="rv-card">
          Aucun indicateur disponible avec ces droits. Contacte ton responsable pour ajuster ton accès.
        </p>
      )}
      {home && (
        <section className="rv-card">
          <small>MES ACCÈS</small>
          <h2>Pages disponibles</h2>
          <div className="rv-links">
            {available
              .filter((i) => i.href !== "/admin")
              .map((i) => (
                <Link key={i.href} href={i.href}>
                  {i.label}
                  <ChevronRight size={14} />
                </Link>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
