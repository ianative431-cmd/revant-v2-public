"use client";

import { useEffect, useState } from "react";

export default function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="rv-feedback">
      {!slow && (
        <div className="rv-skeleton" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <p role="status">
        {slow
          ? "Les données tardent à arriver. Tu peux attendre ou recharger la page."
          : "Chargement des données…"}
      </p>
      {slow && (
        <button
          className="mt-3 min-h-11 px-4 font-semibold underline"
          onClick={() => window.location.reload()}
        >
          Recharger la page
        </button>
      )}
    </div>
  );
}
