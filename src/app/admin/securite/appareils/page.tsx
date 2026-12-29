import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowLeft, Smartphone } from "lucide-react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/server/auth/roles";
import { digestDeviceToken } from "@/server/auth/super-admin";
import DeviceControl from "./DeviceControl";
import "../../_components/activity.css";
import "../sessions.css";

export const dynamic = "force-dynamic";

const labels: Record<string, string> = { approved: "Autorisé", pending: "En attente", revoked: "Révoqué" };
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Niamey" });

export default async function SuperAdminDevicesPage() {
  const user = await requireSuperAdmin();
  const cookieName = process.env.NODE_ENV === "production" ? "__Host-revant-super-admin-device" : "revant-super-admin-device";
  const token = (await cookies()).get(cookieName)?.value;
  const currentDigest = token ? digestDeviceToken(token) : null;
  const { data, error } = await createSupabaseAdminClient().from("super_admin_devices")
    .select("id,device_name,status,created_at,last_seen_at,device_token_digest")
    .eq("user_id", user.id).order("created_at", { ascending: false });

  return (
    <section className="activity-view">
      <header>
        <div>
          <h1>Appareils enregistrés</h1>
          <p>Seul un appareil de confiance avec double authentification permet de modifier ce registre.
            Les dates sont affichées à l’heure de Niamey.</p>
        </div>
        <Link href="/admin/securite"><ArrowLeft size={17} /> Sécurité</Link>
      </header>
      {data && <dl className="activity-stats">
        {Object.entries({ approved: "Autorisés", pending: "En attente", revoked: "Révoqués" }).map(([key, label]) => (
          <div key={key}>
            <dt>{label}<Smartphone aria-hidden /></dt>
            <dd>{data.filter(device => device.status === key).length}</dd>
          </div>
        ))}
      </dl>}
      {error ? <p role="alert">Impossible de charger les appareils. Réessaie dans un instant.</p>
        : !data.length ? (
          <div className="activity-empty">
            <Smartphone /><h2>Aucun appareil enregistré</h2>
            <p>Les connexions par clé des administrateurs sont visibles dans les sessions de l’équipe.</p>
          </div>
        ) : data.map(device => {
          const current = currentDigest && currentDigest === device.device_token_digest;
          return (
            <article className="team-sessions" key={device.id}>
              <h2><Smartphone size={19} />{device.device_name}</h2>
              <p><strong>{labels[device.status] ?? "Statut inconnu"}</strong>{current && " · Cet appareil"}</p>
              <p>Enregistré le {date.format(new Date(device.created_at))}</p>
              <small>{device.last_seen_at ? "Dernière activité le " + date.format(new Date(device.last_seen_at)) : "Aucune activité enregistrée"}</small>
              {(!current || device.status === "pending") && <DeviceControl id={device.id} status={device.status} />}
            </article>
          );
        })}
    </section>
  );
}
