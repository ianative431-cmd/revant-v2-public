"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { acceptAdminTeamInviteAction } from "@/app/admin/mon-equipe/actions";
import { ShieldCheck } from "lucide-react";

export default function AcceptAdminTeamInviteButton({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    setError("");
    try {
      const result = await acceptAdminTeamInviteAction(token);
      if (result?.error) setError(result.error);
      else if (result?.success) {
        router.push("/admin");
        router.refresh();
      }
    } catch {
      setError("Impossible d’accepter l’invitation. Réessaie après avoir vérifié ton compte.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-3">
    {error && <p role="alert" className="rounded-lg border border-[#F2C7C7] bg-[#FFF5F5] p-3 text-xs text-[#B42318]">{error}</p>}
    <button type="button" onClick={accept} disabled={busy} className="w-full rounded-lg bg-[#FF914D] px-4 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
      <ShieldCheck size={15} className="mr-2 inline-block"/>{busy ? "Vérification…" : "Accepter et rejoindre l’équipe"}
    </button>
  </div>;
}
