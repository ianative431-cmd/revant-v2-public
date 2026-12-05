import { redirect } from "next/navigation";

export default function LegacySuperAdminSetupRoute(): never {
  redirect("/super-admin-connexion/initialiser");
}