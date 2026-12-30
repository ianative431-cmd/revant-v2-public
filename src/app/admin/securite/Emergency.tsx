"use client";

import { useState } from "react";
import { Power, ShieldAlert } from "lucide-react";
import "./emergency.css";

export default function Emergency({ ready }: { ready: boolean }) {
  const [state, setState] = useState<"idle" | "pending" | "verify" | "unknown" | "stopped">(ready ? "idle" : "verify");
  async function stop() {
    setState("pending");
    try {
      const response = await fetch("/api/admin/urgence", {
        method: "POST", cache: "no-store", redirect: "error", credentials: "same-origin",
        headers: { "X-Revant-Action": "stop" }, signal: AbortSignal.timeout(25000),
      });
      const { result } = await response.json();
      if (response.ok && result === "stopped") return setState("stopped");
      if (result === "verify") return setState("verify");
    } catch {
      // Never queue an emergency action for offline replay.
    }
    setState("unknown");
  }
  return (
    <section className="emergency-panel" aria-labelledby="emergency-heading">
      <div>
        <h2 id="emergency-heading"><ShieldAlert size={22} aria-hidden /> Arrêt d’urgence</h2>
        <p id="stop-effects">Coupe la boutique, les API et les deux administrations, y compris ton accès.
          La reprise exige deux responsables hors de Revant.</p>
        {state === "verify" && <p>Vérifie ton code pour activer le bouton pendant cinq minutes.</p>}
        {state === "unknown" && <p role="alert">Coupure non confirmée. Vérifie l’état depuis le canal de secours.</p>}
        {state === "stopped" && <p role="status">Verrou activé en base. Vérifie les trois sites et les opérations déjà engagées depuis le canal de secours.</p>}
      </div>
      {state === "verify"
        ? <a href="/verification-admin?purpose=emergency">Vérifier mon identité</a>
        : state !== "stopped" && <button type="button" aria-describedby="stop-effects"
            onClick={stop} disabled={state === "pending"}>
            <Power size={18} aria-hidden />{state === "pending" ? "Coupure en cours…" : "Couper tous les accès"}
          </button>}
    </section>
  );
}
