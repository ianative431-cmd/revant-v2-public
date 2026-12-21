import Link from "next/link";
import { Contact, PrivacyPage, card, primary, secondary } from "@/components/privacy/Privacy";
export const metadata = { title: "Assistance utilisateurs | Revant" };
export default function Help() {
  return (
    <PrivacyPage
      title="Assistance Revant"
      description="Un problème de connexion, de commande ou de livraison ? Retrouve les démarches utiles ou contacte notre équipe."
    >
      <section className={card}>
        <h2 className="text-lg font-bold">Commande ou livraison</h2>
        <p>
          Dans « Mes commandes », ouvre la commande concernée. Tu peux suivre son état, vérifier les frais et
          ouvrir un litige sur les commandes éligibles.
        </p>
        <Link className={primary} href="/compte/support">
          Ouvrir mon assistance
        </Link>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold">Contenu ou comportement abusif</h2>
        <p>
          Signale une annonce ou un vendeur depuis sa fiche et un message depuis la conversation. Les options
          de conversation permettent aussi de bloquer ton interlocuteur. Pour une story, ouvre « Signaler »
          puis choisis l’élément concerné.
        </p>
        <Link href="/compte/blocages" className={secondary}>
          Mes comptes bloqués
        </Link>
      </section>
      <Contact />
      <Link className={secondary} href="/suppression-compte">
        Supprimer mon compte et mes données
      </Link>
      <Link href="/legal/confidentialite" className={secondary}>
        Politique de confidentialité
      </Link>
    </PrivacyPage>
  );
}
