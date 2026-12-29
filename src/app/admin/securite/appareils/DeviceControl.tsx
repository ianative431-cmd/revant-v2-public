"use client";

import { useActionState } from "react";
import { changeSuperAdminDevice } from "@/app/admin-connexion/actions";

export default function DeviceControl({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState(changeSuperAdminDevice, {});
  const approve = status === "pending";
  return (
    <div>
      {(approve || status === "approved") && <details key={status}>
        <summary>{approve ? "Approuver cet appareil" : "Révoquer cet appareil"}</summary>
        <form action={action}>
          <input type="hidden" name="deviceId" value={id} />
          <input type="hidden" name="operation" value={approve ? "approve" : "revoke"} />
          <label><input type="checkbox" name="confirm" required value="yes" disabled={pending} />
            {approve ? "Je reconnais cet appareil." : "Retirer cet appareil de la liste de confiance."}
          </label>
          <button type="submit" disabled={pending} data-approve={approve}>
            {pending ? "Vérification…" : approve ? "Confirmer l’approbation" : "Confirmer la révocation"}
          </button>
        </form>
      </details>}
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </div>
  );
}
