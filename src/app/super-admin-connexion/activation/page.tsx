import OwnerFrame from "../OwnerFrame";
import { redirect } from "next/navigation";
import { loadOwner } from "@/server/auth/owner";
import { hasEnrollment } from "@/server/auth/owner-google";
import Activation from "./Activation";
import { Check, LockKeyhole } from "lucide-react";
import GoogleMark from "@/components/auth/GoogleMark";
import "./activation.css";
export const dynamic = "force-dynamic";

export default async function ActivateOwner({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}) {
  const owner = await loadOwner();
  if (!owner || owner.version !== undefined) redirect("/revant-maitre");
  const verified = await hasEnrollment(owner);
  const { google } = await searchParams;
  return (
    <OwnerFrame title={verified ? "Créer ma clé" : "Activer mon accès"}>
      <ol className="owner-steps" aria-label="Étapes d’activation">
        <li aria-current={!verified ? "step" : undefined}>
          <span>{verified ? <Check size={15} /> : 1}</span> Identité
        </li>
        <li aria-current={verified ? "step" : undefined}><span>2</span> Clé d’accès</li>
      </ol>
      {verified ? (
        <Activation />
      ) : (
        <div className="owner-verify">
          <p>Confirme ton identité avec le compte Google associé à Revant pour créer ta clé de Super Admin.</p>
          {google && (
            <p role="alert">
              {google === "limit"
                ? "Trop de tentatives. Réessaie dans 15 minutes."
                : "Vérification interrompue. Réessaie dans le même navigateur avec le compte Google associé."}
            </p>
          )}
          <a href="/revant-maitre/activation/google?start=1">
            <GoogleMark /> Continuer avec Google
          </a>
          <div className="owner-info">
            <LockKeyhole size={18} />
            <p><strong>Vérification unique</strong>Pour tes prochaines connexions, utilise ton nom, ton prénom et ta clé.</p>
          </div>
        </div>
      )}
    </OwnerFrame>
  );
}
