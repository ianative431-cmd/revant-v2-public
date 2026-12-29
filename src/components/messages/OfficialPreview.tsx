import { BadgeCheck, ChevronRight } from "lucide-react";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function OfficialPreview({ userId }: { userId: string }) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("notifications")
    .select("title,read_at,created_at")
    .eq("user_id", userId).eq("data->>kind", "revant_direct")
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) return <p role="status" className="mt-4 text-sm">Messages officiels temporairement indisponibles.</p>;
  if (!data) return null;
  return (
    <Link href="/messages/revant" prefetch={false}
      className="revant-conversation-row mt-5 flex items-center gap-3 border border-brand-border bg-brand-surface p-4">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#173b30] text-xl font-black italic text-[#dff1b4]">R</span>
      <span className="min-w-0 flex-1">
        <strong className="flex items-center gap-1.5 text-sm">Équipe Revant <BadgeCheck size={17} aria-label="Officiel" /></strong>
        <span className="mt-1 block truncate text-sm">{data.title}</span>
      </span>
      {!data.read_at && <span className="rounded-full bg-[#def0d7] px-2 py-1 text-xs font-bold text-[#254129]">Non lu</span>}
      <ChevronRight aria-hidden size={17} />
    </Link>
  );
}
