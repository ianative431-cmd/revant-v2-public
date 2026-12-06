import { requireSuperAdmin } from "@/server/auth/roles";
import ResourceCenter from "./ResourceCenter";

export const dynamic = "force-dynamic";

export default async function ResourcesPage() {
  const user = await requireSuperAdmin();
  return <ResourceCenter userId={user.id} />;
}
