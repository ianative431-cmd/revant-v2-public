import { BadgeCheck, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { requireUserWithLegalConsent } from "@/server/legal/consent";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MarkNotificationReadButton } from "@/app/compte/notifications/NotificationActions";

export const dynamic = "force-dynamic";
const pageSize = 25;

export default async function OfficialMessages({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireUserWithLegalConsent();
  const page = Math.min(100000, Math.max(1, parseInt((await searchParams).page ?? "1", 10) || 1));
  const offset = (page - 1) * pageSize;
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notifications")
    .select("id,title,body,type,created_at,read_at")
    .eq("user_id", user.id).eq("data->>kind", "revant_direct")
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + pageSize);
  return (
    <main className="revant-messages-page min-h-screen bg-brand-bg px-4 py-8 pb-28 text-brand-text">
      <div className="mx-auto max-w-2xl">
        <Link href="/messages" className="inline-flex min-h-11 items-center gap-1 text-sm">
          <ChevronLeft size={16} />Messages
        </Link>
        <header className="mb-5 rounded-3xl bg-[#163d31] p-6 text-white">
          <h1 className="flex items-center gap-2 text-2xl font-bold">Équipe Revant <BadgeCheck size={21} /></h1>
          <p className="mt-2 text-sm text-[#e1efcd]">Messages officiels · Revant ne te demandera jamais ta clé par message.</p>
        </header>
        <div className="grid gap-4">
          {error ? <p role="alert">Impossible de charger tes messages. Réessaie dans un instant.</p>
            : !data.length ? <p>Aucun message officiel sur cette page.</p>
            : data.slice(0, pageSize).map(item => (
              <article key={item.id} className="min-w-0 rounded-2xl border border-brand-border bg-brand-surface p-5 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted">
                  <span>{item.type === "promotion" ? "Promotion" : "Information"}</span> ·
                  <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("fr-FR", {
                    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Niamey",
                  })}</time>
                  {!item.read_at && <strong>Non lu</strong>}
                </div>
                <h2 className="mt-3 text-lg font-bold">{item.title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed">{item.body}</p>
                {!item.read_at && <MarkNotificationReadButton notificationId={item.id} />}
              </article>
            ))}
          <nav className="flex flex-wrap justify-between gap-3 text-sm underline" aria-label="Pages de messages">
            {page > 1 && <Link href={"/messages/revant?page=" + (page - 1)}>Plus récents</Link>}
            {data && data.length > pageSize && <Link href={"/messages/revant?page=" + (page + 1)}>Plus anciens</Link>}
          </nav>
          <Link className="py-3 text-center text-sm font-semibold underline" href="/compte/support/nouveau">Contacter le support</Link>
        </div>
      </div>
    </main>
  );
}
