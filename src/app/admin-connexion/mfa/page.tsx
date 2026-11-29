import { redirect } from "next/navigation";

export default function LegacySuperAdminSecurityRoute(): never {
  redirect("/admin-connexion");
}
