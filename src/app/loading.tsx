export default function Loading() {
  // Keep the shared app shell visible while the next route is prepared.
  // No full-page interstitial: navigation should feel continuous.
  return <div role="status" className="fixed inset-x-0 top-0 z-[99] h-1 animate-pulse bg-brand-accent motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>;
}
