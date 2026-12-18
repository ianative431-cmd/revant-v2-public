"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function Refresh() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      aria-label="Actualiser les livraisons"
      onClick={() => start(() => router.refresh())}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-brand-border bg-brand-surface"
    >
      <RefreshCw size={18} className={pending ? "motion-safe:animate-spin" : ""} aria-hidden />
    </button>
  );
}
