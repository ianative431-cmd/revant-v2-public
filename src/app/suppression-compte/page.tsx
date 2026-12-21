import Link from "next/link";
import { Contact, DataEffects, PrivacyPage, card, primary, secondary } from "@/components/privacy/Privacy";
export const metadata = { title: "Supprimer son compte et ses données | Revant" };
export default function DeleteInfo() {
  return (
    <PrivacyPage
      title="Supprimer son compte Revant"
      description="Tu peux demander la suppression du compte et de ses données depuis ce site, même si tu as désinstallé l’application."
    >
      <section className={card}>
        <h2 className="text-lg font-bold">Faire la demande en ligne</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Connecte-toi avec ton compte Revant.</li>
          <li>Dans « Mon compte », sélectionne la suppression du compte, puis lis les conséquences.</li>
          <li>
            Recopie la phrase de confirmation et envoie la demande. Le suivi et l’annulation avant prise en
            charge sont disponibles au même endroit.
          </li>
        </ol>
        <Link className={primary} href="/compte/suppression">
          Demander la suppression de mon compte
        </Link>
      </section>
      <DataEffects />
      <Contact erasure />
      <Link className={secondary} href="/legal/confidentialite">
        Politique de confidentialité
      </Link>
    </PrivacyPage>
  );
}
