import { redirect } from "next/navigation";

export default function ConfigureSuperAdminPage(): never {
  redirect("/admin-connexion/initialiser");
}
