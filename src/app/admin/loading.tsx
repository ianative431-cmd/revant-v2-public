"use client";

import { useEffect, useState } from "react";

export default function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="py-10 text-center text-sm">
      <div className="fixed inset-x-0 top-0 z-[99] h-1 animate-pulse bg-brand-accent motion-reduce:animate-none" />
      <p role="status">
        {slow ? "Les données tardent à arriver. Tu peux attendre ou recharger la page." : "Chargement des données…"}
      </p>
      {slow && (
        <button className="mt-3 min-h-11 px-4 font-semibold underline" onClick={() => window.location.reload()}>
          Recharger la page
        </button>
      )}
    </div>
  );
}
