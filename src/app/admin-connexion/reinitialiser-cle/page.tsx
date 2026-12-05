import { redirect } from "next/navigation";

export default function LegacySuperAdminRecoveryRoute(): never {
  redirect("/super-admin-connexion/reinitialiser-cle");
}