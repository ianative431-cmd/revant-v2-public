import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/server/auth/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import OfficialBadge from "@/components/OfficialBadge";
import "../operations.css";

const tiers = ["simple", "certified", "pro"];
export default async function Certification({
  searchParams,
}: {
  searchParams: Promise<{ users?: string; q?: string; p?: string; result?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams,
    users = params.users === "1",
    q = (typeof params.q === "string" ? params.q : "")
      .replace(/[^\p{L}\p{N} -]/gu, "")
      .trim()
      .slice(0, 72),
    page = Math.min(100000, Math.max(0, Number(params.p) | 0));
  const url = "?users=" + Number(users) + "&q=" + encodeURIComponent(q) + "&p=";
  const key = users ? "profile_id" : "shop_id";
  const db = createSupabaseAdminClient();
  const start = page * 20;
  const id = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(q);
  const profiles = db
    .from("profiles")
    .select("id,display_name,first_name,last_name,city")
    .order("created_at", { ascending: false })
    .order("id");
  const shops = db
    .from("shops")
    .select("id,name,slug,city,is_pro")
    .order("created_at", { ascending: false })
    .order("id");
  const phone = q.replace(/[ -]/g, "");
  const fields = ["display_name", "first_name", "last_name"].map((k) => k + ".ilike.%" + q + "%");
  if (/^\d+$/.test(phone)) fields.push("phone.ilike.%" + phone + "%");
  const parts = q.split(/\s+/);
  if (parts.length > 1) {
    const first = parts[0],
      rest = parts.slice(1).join(" ");
    fields.push(
      "and(first_name.ilike.%" + first + "%,last_name.ilike.%" + rest + "%)",
      "and(last_name.ilike.%" + first + "%,first_name.ilike.%" + rest + "%)",
    );
  }
  const result = users
    ? await (id ? profiles.eq("id", q) : q ? profiles.or(fields.join(",")) : profiles).range(
        start,
        start + 20,
      )
    : await (
        id ? shops.eq("id", q) : q ? shops.or("name.ilike.%" + q + "%,slug.ilike.%" + q + "%") : shops
      ).range(start, start + 20);
  if (result.error) throw Error("Recherche indisponible");
  const rows = result.data.slice(0, 20);
  const badges = rows.length
    ? await db
        .from("official_badges")
        .select("shop_id,profile_id,tier")
        .in(
          key,
          rows.map((r) => r.id),
        )
    : { data: [], error: null };
  if (badges.error) throw Error("Registre indisponible");
  async function save(form: FormData) {
    "use server";
    const actor = await requireSuperAdmin();
    const target = String(form.get("id")),
      tier = String(form.get("tier"));
    if (!tiers.includes(tier) || !target) return;
    const { error } = await createSupabaseAdminClient()
      .from("official_badges")
      .upsert(
        {
          ...(key === "shop_id" ? { shop_id: target } : { profile_id: target }),
          tier,
          updated_by: actor.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: key },
      );
    revalidatePath("/admin/certification");
    revalidatePath("/shop/[slug]", "page");
    revalidatePath("/compte");
    redirect("/admin/certification" + url + page + "&result=" + (error ? "error" : "ok"));
  }
  return (
    <main className="op-center">
      <header>
        <small>REVANT · CONFIANCE</small>
        <h1>Certification</h1>
        <div>
          Simple · <OfficialBadge tier="certified" /> Certifié · <OfficialBadge tier="pro" /> Pro
        </div>
        <p>Le badge concerne uniquement la fiche choisie. Les droits et abonnements restent inchangés.</p>
      </header>
      <nav>
        <Link aria-current={!users ? "page" : undefined} href="?users=0">
          Boutiques
        </Link>
        <Link aria-current={users ? "page" : undefined} href="?users=1">
          Utilisateurs
        </Link>
      </nav>
      <form>
        <input type="hidden" name="users" value={Number(users)} />
        <input
          name="q"
          aria-label="Recherche"
          key={String(users) + q}
          defaultValue={q}
          placeholder={users ? "Nom, téléphone ou ID" : "Boutique ou identifiant"}
        />
        <button>Rechercher</button>
      </form>
      {params.result && (
        <p role="status">{params.result === "ok" ? "Badge enregistré." : "Enregistrement impossible."}</p>
      )}
      {!rows.length && (
        <p role="status">
          {q ? "Aucun résultat. Essaie un autre nom ou un identifiant." : users
            ? "Aucun profil à certifier sur cette page."
            : "Aucune boutique à certifier sur cette page. Pour vérifier un profil, ouvre Utilisateurs."}
        </p>
      )}
      {rows.map((r) => {
        const tier =
          badges.data?.find((b) => b[key] === r.id)?.tier ?? ("is_pro" in r && r.is_pro ? "pro" : "simple");
        const name =
          "name" in r ? r.name : r.display_name || [r.first_name, r.last_name].join(" ").trim() || "Compte";
        return (
          <article key={r.id}>
            <div>
              <strong>
                {name}
                <OfficialBadge tier={tier} />
              </strong>
              <p>
                {"slug" in r ? r.slug : r.id} · {r.city || "Ville inconnue"}
              </p>
            </div>
            <form action={save}>
              <input type="hidden" name="id" value={r.id} />
              <select key={tier} aria-label={"Statut de " + name} name="tier" defaultValue={tier}>
                <option value="simple">Simple</option>
                <option value="certified">Certifié</option>
                <option value="pro">Pro</option>
              </select>
              <button>Enregistrer</button>
            </form>
          </article>
        );
      })}
      <nav>
        {page > 0 && <Link href={url + (page - 1)}>Précédent</Link>}
        {result.data.length > 20 && <Link href={url + (page + 1)}>Suivant</Link>}
      </nav>
    </main>
  );
}
