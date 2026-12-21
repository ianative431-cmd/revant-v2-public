import { redirect } from "next/navigation";

export default function AdminReportsLegacyPage(): never {
  redirect("/admin/avis#signalements");
}
