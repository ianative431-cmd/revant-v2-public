"use client";

import { RefreshCw } from "lucide-react";

export default function AdminPageError() {
  return (
    <div className="rv-feedback rv-retry">
      <RefreshCw size={25} aria-hidden="true" />
      <p role="alert">Impossible de charger cette page pour le moment.</p>
      <button className="mt-3 min-h-11 px-4 font-semibold underline" onClick={() => window.location.reload()}>
        Recharger la page
      </button>
    </div>
  );
}
