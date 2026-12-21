import { card, PrivacyPage, PrivacyLinks } from "./Privacy";
import { CONTACT_EMAIL, PRIVACY_TIMING } from "@/content/legal/contact";
export default function Notice() {
  return (
    <PrivacyPage
      title="Politique de confidentialité"
      description="Cette politique s’applique au site Revant et aux applications Revant pour Android, iPhone et iPad."
    >
      <section className={card}>
        <h2 className="text-lg font-bold">Responsable et contact</h2>
        <p>
          Revant traite les données nécessaires au fonctionnement de sa place de marché. Pour toute question
          sur tes données, écris à{" "}
          <a href={"mailto:" + CONTACT_EMAIL} className="underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold">Données et utilisations</h2>
        <ul className="list-disc space-y-3 pl-5">
          <li>
            <b>Compte.</b> Nom, coordonnées, identifiant, ville, photo et préférences servent à créer le
            compte, se connecter, personnaliser la plateforme et gérer l’assistance.
          </li>
          <li>
            <b>Annonces et échanges.</b> Photos, descriptions, avis, favoris, recherches, messages et
            signalements permettent de présenter les offres, de faciliter les échanges et de modérer les
            contenus.
          </li>
          <li>
            <b>Commandes.</b> Articles, montants, adresses, contacts, lieux de livraison et historique des
            transactions servent au traitement des achats, des livraisons et des litiges. Les justificatifs et
            informations de versement ne sont demandés que pour les démarches qui les nécessitent.
          </li>
          <li>
            <b>Fonctionnement.</b> Adresse IP, journaux techniques, identifiants de session, événements
            d’utilisation et préférences de cookies servent à protéger les accès, corriger les erreurs et
            mesurer les performances.
          </li>
          <li>
            <b>Autorisations.</b> L’appareil photo et les images choisies servent à publier une photo ou à
            rechercher un produit. Les identifiants techniques de notification servent aux alertes que tu
            actives. Tu peux refuser ou retirer ces autorisations dans les réglages de l’appareil.
          </li>
        </ul>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold">Qui reçoit ces données ?</h2>
        <p>
          Les visiteurs voient les contenus publiés, dont les annonces, les informations publiques des
          boutiques et les avis. Les participants voient leurs échanges. Le vendeur et le livreur désigné
          reçoivent les informations nécessaires à la commande. L’équipe habilitée intervient pour
          l’assistance, la modération et les obligations légales.
        </p>
        <p>
          Revant utilise Render pour l’hébergement et Supabase pour le stockage, les comptes et les données.
          Selon le service choisi, des prestataires d’authentification, de SMS ou d’envoi de notifications,
          dont Google et Apple, traitent les informations nécessaires. Les traitements peuvent avoir lieu hors
          du pays de résidence.
        </p>
        <p>
          Les échanges avec Revant utilisent HTTPS. Revant ne vend pas les données personnelles à des tiers à
          des fins publicitaires.
        </p>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold">Conservation et droits</h2>
        <p>
          Les données de compte sont conservées durant l’utilisation du service. Les données nécessaires aux
          transactions, à la lutte contre la fraude ou à un litige peuvent être conservées après clôture
          pendant la période imposée par la loi ou nécessaire au règlement du dossier. Les autres données sont
          supprimées ou anonymisées lors du traitement de la demande.
        </p>
        <p>
          Tu peux modifier ton profil, gérer les alertes et les cookies, demander l’accès, la rectification,
          l’export ou la suppression de tes données à l’adresse de contact. Pour supprimer le compte et ses
          données depuis l’application, ouvre Mon compte puis Suppression du compte. Tu peux aussi utiliser le
          lien ci-dessous depuis un navigateur.
        </p>
        <p>{PRIVACY_TIMING}</p>
      </section>
      <PrivacyLinks />
    </PrivacyPage>
  );
}
