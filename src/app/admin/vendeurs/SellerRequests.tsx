import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserRoles, requireSuperAdmin } from "@/server/auth/roles";

const path = "/admin/vendeurs";

async function decide(form: FormData) {
  "use server";
  const admin = await requireSuperAdmin();
  const id = String(form.get("requestId"));
  const decision = String(form.get("decision"));
  if (decision !== "approve" && decision !== "reject") redirect(path);
  const client = createSupabaseAdminClient();
  const db = client as unknown as SupabaseClient;
  const { data: request } = await db.from("seller_signup_requests")
    .select("id,phone,first_name,last_name,legal_consent").eq("id", id).eq("status", "pending").maybeSingle();
  if (!request) redirect(path);

  let userId: string | null = null;
  if (decision === "approve") {
    // Numéro non confirmé : seul le code SMS à la connexion peut ouvrir une session.
    const { data, error } = await client.auth.admin.createUser({
      phone: request.phone,
      user_metadata: { legal_consent: request.legal_consent },
    });
    if (error || !data.user) redirect(path + "?demande=echec");
    userId = data.user.id;
    const { data: profile } = await db.from("profiles")
      .update({ first_name: request.first_name, last_name: request.last_name })
      .eq("id", userId).select("id").maybeSingle();
    if (!profile) {
      await client.auth.admin.deleteUser(userId);
      redirect(path + "?demande=echec");
    }
  }
  const { data: decided } = await db.from("seller_signup_requests")
    .update({ status: decision === "approve" ? "approved" : "rejected", user_id: userId, decided_by: admin.id, decided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").select("id").maybeSingle();
  if (!decided && userId) await client.auth.admin.deleteUser(userId);
  revalidatePath(path);
  redirect(path);
}

export default async function SellerRequests() {
  if (!(await getCurrentUserRoles()).includes("super_admin")) return null;
  const { data, error } = await (createSupabaseAdminClient() as unknown as SupabaseClient)
    .from("seller_signup_requests").select("id,phone,first_name,last_name")
    .eq("status", "pending").order("created_at").limit(50);

  return (
    <section className="space-y-3 text-sm">
      <h2 className="font-bold">Demandes vendeur par téléphone</h2>
      {error ? <p role="alert">Impossible de charger les demandes.</p> : !data?.length ? <p>Aucune demande en attente.</p> : data.map((r) => (
        <form key={r.id} action={decide} className="flex flex-wrap items-center gap-3 rounded-2xl border border-current/15 p-4">
          <input type="hidden" name="requestId" value={r.id} />
          <span className="mr-auto">{r.first_name} {r.last_name} · {r.phone} (non vérifié)</span>
          <button name="decision" value="approve" className="min-h-11 rounded-xl border px-4 font-bold">Accepter</button>
          <button name="decision" value="reject" className="min-h-11 rounded-xl border px-4 font-bold">Refuser</button>
        </form>
      ))}
    </section>
  );
}
