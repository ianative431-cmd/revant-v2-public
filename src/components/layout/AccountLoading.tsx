// Neutral skeleton only. Account data is always loaded by the protected route.
import { Translated } from "@/components/region/RegionalProvider";
export default function AccountLoading() {
  return (
    <main role="status" aria-busy="true" className="mx-auto w-full max-w-2xl px-5 py-8 text-brand-text">
      <span className="sr-only">
        <Translated>Chargement…</Translated>
      </span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="mb-7 flex items-center gap-4">
          <div className="size-11 rounded-full bg-brand-border" />
          <div className="h-6 w-2/5 rounded-xl bg-brand-border" />
        </div>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="mb-3 flex items-center gap-4 rounded-2xl border border-brand-border bg-brand-surface p-5"
          >
            <div className="size-11 rounded-2xl bg-brand-bg" />
            <div className="flex-1">
              <div className="mb-3 h-3 w-2/3 rounded-xl bg-brand-border" />
              <div className="h-2 w-1/2 rounded-xl bg-brand-border" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
