import { requireOpenService } from "@/server/security/gate";
import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";
import { createGeniusTrial, verifyGeniusTrial } from "@/server/integrations/geniuspay-sandbox.mjs";
import { startTrial, verifyTrial } from "./sandbox.mjs";

type Trial = Tables<"revant_pay_sandbox">;
type Config = { provider: Trial["provider"]; environment: "sandbox"; secretKey: string };
export type TrialStatus = Trial["status"];

const db = () => createSupabaseAdminClient(AbortSignal.timeout(8_000));

export async function buyerTrial(orderId: string, buyerId: string, provider: Trial["provider"]) {
  const { data, error } = await db()
    .from("revant_pay_sandbox")
    .select("*")
    .eq("order_id", orderId)
    .eq("buyer_id", buyerId)
    .eq("provider", provider)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Trial unavailable");
  return data;
}

export async function reserveTrial(
  orderId: string,
  buyerId: string,
  requestId: string,
  amount: number,
  fee: number,
  scenario: string,
  provider: Trial["provider"],
) {
  const { data, error } = await db().rpc("reserve_revant_pay_sandbox", {
    p_order_id: orderId,
    p_buyer_id: buyerId,
    p_request_id: requestId,
    p_expected_amount: amount,
    p_expected_fee: fee,
    p_scenario: scenario,
    p_provider: provider,
  });
  if (error) throw new Error("Reservation unavailable");
  return data?.[0] ?? null;
}

export async function checkTrial(row: Trial, config: Config, create = false) {
  if (config.provider !== row.provider || config.environment !== "sandbox") throw new Error("Wrong sandbox");
  if (row.status !== "pending" && row.status !== "paid") return;
  if (!create) {
    // Rotate the queue even on timeout so one unresolved trial cannot block later ones.
    const { error } = await db()
      .from("revant_pay_sandbox")
      .update({ checked_at: new Date().toISOString() })
      .eq("id", row.id);
    if (error) throw new Error("Check unavailable");
  }

  await requireOpenService();
  const options = { config };
  const result =
    config.provider === "geniuspay"
      ? create
        ? await createGeniusTrial(row, options)
        : await verifyGeniusTrial(row, options)
      : create
        ? await startTrial(row, options)
        : await verifyTrial(row, options);

  // Never persist checkout links, raw callbacks or phone numbers. Compare the previous
  // state so an earlier poll cannot overwrite a webhook that has already confirmed it.
  const query = db()
    .from("revant_pay_sandbox")
    .update({
      status: result.status,
      provider_reference: result.provider_reference,
      checked_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("status", row.status);
  const guarded = row.provider_reference
    ? query.eq("provider_reference", row.provider_reference)
    : query.is("provider_reference", null);
  const { data, error } = await guarded.select("id");
  if (error) throw new Error("Check unavailable");
  if (data?.length && "checkout" in result && typeof result.checkout === "string") return result.checkout;
}

export async function checkNotification(id: string, config: Config) {
  const { data, error } = await db()
    .from("revant_pay_sandbox")
    .select("*")
    .eq("provider", config.provider)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Trial unavailable");
  if (data) await checkTrial(data, config);
}

export async function checkPending(config: Config) {
  const until = new Date(Date.now() - 60_000).toISOString();
  const { data, error } = await db()
    .from("revant_pay_sandbox")
    .select("*")
    .eq("provider", config.provider)
    .eq("status", "pending")
    .lt("created_at", until)
    .or("checked_at.is.null,checked_at.lt." + until)
    .order("checked_at", { ascending: true, nullsFirst: true })
    .order("created_at")
    .limit(5);
  if (error) throw new Error("Trials unavailable");
  const checks = await Promise.allSettled(data.map((row) => checkTrial(row, config)));
  return { checked: checks.length, unresolved: checks.filter((r) => r.status === "rejected").length };
}
