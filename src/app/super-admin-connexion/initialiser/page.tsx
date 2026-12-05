import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import SecureConfigureForm from "@/app/admin-connexion/configurer/SecureConfigureForm";

export const dynamic = "force-dynamic";

export default async function InitialiserSuperAdminPage() {
  const db = createSupabaseAdminClient();
  const { count, error } = await db.from("super_admin_identities").select("user_id", { count: "exact", head: true });
  if (error) redirect("/super-admin-connexion?reason=setup-unavailable");
  if ((count ?? 0) > 0) redirect("/super-admin-connexion");
  return <SecureConfigureForm />;
}