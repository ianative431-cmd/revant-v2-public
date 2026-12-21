import ReportContentButton from "@/components/reports/ReportContentButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { sendTextMessage } from "@/app/messages/actions";
import { blockUserFromConversation } from "@/server/messages/block-actions";

type ConversationRow = { id: string; buyer_id: string; seller_id: string; shop_id: string | null; created_at: string; updated_at: string };
type MessageRow = { id: string; conversation_id: string; sender_id: string; type: string; body: string | null; created_at: string };

export default async function MessageThreadPage({ params, searchParams }: { params: Promise<{ conversationId: string }>; searchParams: Promise<{ status?: string }> }) {
  const user = await requireUserWithLegalConsent();
  const { conversationId } = await params;
  const { status } = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(conversationId)) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .select("id,buyer_id,seller_id,shop_id,created_at,updated_at")
    .eq("id", conversationId)
    .maybeSingle<ConversationRow>();
  if (conversationError) throw conversationError;
  if (!conversation || (conversation.buyer_id !== user.id && conversation.seller_id !== user.id)) notFound();

  const { data, error: messagesError } = await supabase
    .from("messages")
    .select("id,conversation_id,sender_id,type,body,created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<MessageRow[]>();
  if (messagesError) throw messagesError;
  const messages = [...(data ?? [])].reverse();
  const isBuyer = conversation.buyer_id === user.id;
  let title = isBuyer ? "Conversation avec le vendeur" : "Conversation avec l’acheteur";
  if (conversation.shop_id) {
    const { data: shop, error: shopError } = await supabase.from("shops").select("name").eq("id", conversation.shop_id).maybeSingle();
    if (shopError) throw shopError;
    if (shop?.name) title = shop.name;
  }

  return (
    <main className="revant-message-thread min-h-screen bg-brand-bg px-3 py-5 pb-8 text-brand-text sm:px-4">
      <div className="revant-message-thread-layout mx-auto flex min-h-[82vh] max-w-3xl flex-col">
        <Link href="/messages" className="text-sm text-brand-muted">← Tous les messages</Link>
        <header className="revant-message-thread-header mt-4 rounded-t-2xl border border-brand-border bg-brand-surface p-4 shadow-sm">
          <h1 className="text-lg font-black">{title}</h1>
          <p className="mt-1 text-xs text-brand-muted">Échanges privés entre les participants de cette conversation.</p>
          <details data-inline-section="" className="mt-3">
            <summary className="cursor-pointer text-xs font-semibold text-brand-muted">Options de conversation</summary>
            <form action={blockUserFromConversation} className="mt-3">
              <input type="hidden" name="conversationId" value={conversation.id} />
              <button type="submit" className="rounded-full border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                Bloquer cet utilisateur
              </button>
            </form>
            <p className="mt-2 text-[11px] text-brand-muted">Le blocage empêche les nouveaux messages et masque cette conversation des deux côtés.</p>
          </details>
          <ReportContentButton label="Signaler un message" targets={messages.filter(m=>m.sender_id!==user.id).reverse().map(m=>({
            id:m.id,type:"message" as const,label:new Date(m.created_at).toLocaleString("fr-FR")+" · "+(m.body??"Pièce jointe").slice(0,44)
          }))}/>
        </header>
        <section className="revant-message-thread-body flex-1 space-y-3 border-x border-brand-border bg-brand-surface px-4 py-5">
          {messages.length === 0 ? (
            <p className="py-12 text-center text-sm text-neutral-500">Aucun message. Tu peux commencer la conversation ci-dessous.</p>
          ) : messages.map((message) => (
            <div key={message.id} className={`flex ${message.sender_id === user.id ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2.5 ${message.sender_id === user.id ? "rounded-br-sm bg-brand-accent text-white" : "rounded-bl-sm bg-brand-surface-soft text-brand-text"}`}>
                <p className="whitespace-pre-wrap break-words text-sm">{message.body ?? (message.type === "order_link" ? "Commande partagée" : message.type === "product_link" ? "Produit partagé" : "Élément partagé")}</p>
                <p className={`mt-1 text-right text-[10px] ${message.sender_id === user.id ? "text-white/65" : "text-brand-muted"}`}>
                  {new Date(message.created_at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          ))}
        </section>
        {status === "error" && <p role="status" className="bg-red-50 px-4 py-2 text-xs text-red-700">Le message n’a pas pu être envoyé. Réessaie.</p>}
        <form action={sendTextMessage} className="revant-message-composer flex items-end gap-2 rounded-b-2xl border border-brand-border bg-brand-surface p-3 shadow-sm">
          <input type="hidden" name="conversationId" value={conversationId} />
          <label className="flex-1">
            <span className="sr-only">Ton message</span>
            <textarea name="body" required maxLength={2000} rows={2} placeholder="Écrire un message…" className="max-h-36 min-h-12 w-full resize-y rounded-xl border border-brand-border bg-brand-bg px-3 py-2.5 text-sm text-brand-text outline-none placeholder:text-brand-muted focus:border-[var(--brand-accent)]" />
          </label>
          <button type="submit" className="rounded-full bg-brand-accent px-4 py-3 text-sm font-bold text-white">Envoyer</button>
        </form>
      </div>
    </main>
  );
}
