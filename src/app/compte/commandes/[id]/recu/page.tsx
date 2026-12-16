import { notFound } from "next/navigation";
import ReceiptTicket from "./ReceiptTicket";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { getOrderById } from "@/server/orders/orders";
import { generateQrCodeDataUrl } from "@/lib/qr";
import { env } from "@/lib/env";

type Props = { params: Promise<{ id: string }> };

export default async function RecuPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUserWithLegalConsent();
  const supabase = await createSupabaseServerClient();
  const order = await getOrderById(supabase, id);

  // The receipt is buyer-only: sellers can see only their own order lines,
  // not the complete multi-shop order total or another buyer's account data.
  if (!order || order.buyer_id !== user.id || order.status !== "delivered" || order.items.length === 0)
    notFound();

  const verifyUrl = `${env.siteUrl()}/compte/commandes/${order.id}/recu`;
  const qrCodeDataUrl = await generateQrCodeDataUrl(verifyUrl);

  const money = (value: number, currency = order.currency) =>
    Number(value).toLocaleString("fr-FR") + " " + currency.trim();
  const date = (value: string) =>
    new Date(value).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Africa/Niamey" });
  return (
    <ReceiptTicket
      qr={qrCodeDataUrl}
      number={order.order_number}
      reference={order.id.slice(0, 8)}
      ordered={date(order.placed_at ?? order.created_at)}
      delivered={order.delivered_at ? date(order.delivered_at) : null}
      subtotal={money(order.subtotal)}
      deliveryFee={money(order.delivery_fee)}
      total={money(order.total_amount)}
      items={order.items.map((item) => ({
        label:
          item.product_name + (item.variant_label ? " · " + item.variant_label : "") + " × " + item.quantity,
        amount: money(item.line_total, item.currency),
      }))}
    />
  );
}
