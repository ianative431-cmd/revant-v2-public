import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import SecureConfigureForm from "../configurer/SecureConfigureForm";

export const dynamic = "force-dynamic";

export default async function InitialiserSuperAdminPage() {
  const db = createSupabaseAdminClient();
  const { count, error } = await db.from("super_admin_identities")
    .select("user_id", { count: "exact", head: true });
  if (error) redirect("/admin-connexion?reason=setup-unavailable");
  if ((count ?? 0) > 0) redirect("/admin-connexion");
  return <SecureConfigureForm />;
}
