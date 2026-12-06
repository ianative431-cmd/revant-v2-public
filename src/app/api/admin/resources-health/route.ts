import { requireSuperAdmin } from "@/server/auth/roles";
import { HEALTH_TARGETS, checkHealth } from "@/app/admin/ressources/health.mjs";

export const dynamic = "force-dynamic";
export async function GET() {
  await requireSuperAdmin();
  const checks = await Promise.all(HEALTH_TARGETS.map(target => checkHealth(target)));
  return Response.json({ checkedAt: new Date().toISOString(), checks }, { headers: { "Cache-Control": "private, no-store" } });
}
