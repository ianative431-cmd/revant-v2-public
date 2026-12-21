# Publier Revant sur Google Play et l’App Store

La version 1.0.0 concerne la place de marché `ne.revant.marketplace`. Les applications privées d’administration restent en dehors du dossier. Les étapes ci-dessous précèdent la soumission.

## Fiche commune

Reprendre les textes de [listing-fr.json](listing-fr.json), catégorie Shopping. Le contact public est ianative431@gmail.com. Le délai de traitement est de 14 jours après vérification de l’identité. Valider les conditions, les règles de vente, les droits sur les visuels, les pays de distribution et les durées de conservation.

- [Politique de confidentialité](https://revant-v2-ui-premium.onrender.com/legal/confidentialite)
- [Assistance](https://revant-v2-ui-premium.onrender.com/assistance)
- [Suppression de compte et des données](https://revant-v2-ui-premium.onrender.com/suppression-compte)

Vérifier les trois URL dans un navigateur déconnecté, leur disponibilité continue et leur lisibilité depuis les pays ciblés. Dans Play Console, renseigner le lien de suppression dans Sécurité des données. Dans App Store Connect, renseigner l’URL de confidentialité et l’URL d’assistance.

## Créer les comptes éditeur

Revant est le nom de l’application. Le titulaire est la personne ou l’entreprise qui signe les contrats et reçoit les avis des boutiques. Réserver les champs d’identité aux consoles officielles.

- [Google Play Console](https://play.google.com/console/signup) accepte l’inscription au [Niger](https://support.google.com/googleplay/android-developer/answer/9306917?hl=fr). Prévoir [25 USD en une fois](https://support.google.com/googleplay/android-developer/answer/6112435?hl=fr). Choisir le type de compte correspondant à l’activité, vérifier les coordonnées et l’identité et, si demandé, confirmer l’accès à un vrai téléphone Android. Consulter les conditions spécifiques aux organisations et aux services financiers avant d’activer une activité réglementée.
- [Apple Developer Program](https://developer.apple.com/programs/enroll/) demande un compte Apple avec authentification à deux facteurs. Prévoir 99 USD par an ou le tarif local indiqué à l’inscription. Pour une inscription individuelle, Apple affiche le nom légal de la personne comme vendeur. Pour une organisation, préparer la dénomination officielle, le numéro D‑U‑N‑S, le site de l’entreprise, son adresse professionnelle et le pouvoir de signer les contrats.
- Confirmer les tarifs à l’écran avant tout règlement. Vérifier la disponibilité de l’identifiant dans les deux consoles. Une fois les comptes ouverts, accorder des accès nominaux à l’équipe et conserver les secrets de signature hors du dépôt.


## Déclarations à valider sur la version signée

Comparer le trafic fonctionnel des parcours normaux, le rapport de confidentialité Xcode et les SDK réellement livrés aux questionnaires. Les associations ci-dessous servent à préparer les réponses. Elles ne constituent pas une déclaration envoyée.

| Données à examiner | Usages et destinataires | Point à confirmer |
| --- | --- | --- |
| Nom, identifiant, e-mail, téléphone, avatar | Compte et assistance, Supabase Auth, prestataire de connexion | Données liées au compte, champs optionnels selon le mode de connexion |
| Ville, adresse, téléphone de livraison | Livraison, vendeur et livreur concernés | Distinguer une adresse saisie, une localisation approximative et une position GPS effectivement transmise |
| Photos, annonces, avis, profil, messagerie, support | Publication, destinataires, modération, stockage | Séparer contenu public et échanges privés, préciser les médias envoyés |
| Recherches, favoris, interactions | Personnalisation et statistiques | Séparer les éléments restés sur le téléphone des événements transmis |
| Historique d’achat, montants, versements, justificatifs | Commandes, litiges et contrôles, prestataires actifs | Inventorier les données financières réellement accessibles à Revant et les obligations de conservation |
| Jetons push, identifiants techniques, IP, diagnostics | Alertes, fiabilité et prévention de la fraude, hébergeur, Apple et Google | Vérifier les SDK tiers, les journaux, l’association au compte et les durées |

Distinguer sous-traitance et partage au sens de chaque boutique. Documenter la collecte obligatoire ou facultative, les finalités, le chiffrement en transit, la suppression et tout suivi entre apps ou sites. Examiner ATT si un tel suivi existe. Vérifier le manifeste Apple et les déclarations associées aux API à motif obligatoire. Compléter les questionnaires d’âge, de public cible, de publicité, de fonctions financières et de chiffrement à partir du produit réellement livré. La messagerie et les contenus utilisateurs sont présents.

## Recette avant examen

1. Préparer deux comptes de démonstration isolés et durables, un acheteur et une boutique, avec des annonces autorisées et une commande de test. Prévoir un troisième compte jetable pour essayer la clôture. Fournir les accès uniquement dans les champs privés App Access et App Review. Vérifier que les examinateurs peuvent se connecter depuis l’étranger sans dépendre d’un SMS personnel.
2. Essayer accueil, recherche, fiche, favoris, panier, prix total, commande de bien physique, suivi et retour arrière. Utiliser des paiements simulés en environnement dédié. Vérifier le prix et les frais au dernier écran. Garder désactivées les ventes numériques de mise en avant, d’abonnement ou de fonctions Pro jusqu’à validation des règles de facturation Apple et Google.
3. Vérifier l’acceptation des règles avant publication, les filtres, la modération, le signalement des annonces, avis et messages et le blocage dans les deux sens. Confier à une personne le suivi quotidien des signalements et documenter les décisions.
4. Tester [la clôture complète](traitement-suppressions.md), y compris les fichiers, la confirmation et l’expiration des sessions. Contrôler que le délai de 14 jours apparaît et que la date d’échéance concorde avec la vérification.
5. Essayer sur téléphone réel la caméra, la sélection d’une photo, le refus des permissions, la déconnexion, une perte de réseau et la reprise. Configurer et tester FCM et APNs, les préférences, le bon destinataire et l’ouverture d’une commande depuis une notification. Vérifier la lisibilité en thème sombre, avec texte agrandi et lecteur d’écran.
6. Suivre [les instructions de signature](../MOBILE_RELEASE.md). Conserver les clés dans le gestionnaire de secrets. Incrémenter le numéro de build des deux cibles iOS et le versionCode Android. Garder les services et les comptes de revue disponibles pendant tout l’examen.

## Google Play

- Cibler Android 16, API 36 au minimum. Examiner le manifeste fusionné et la compatibilité 16 Ko de toute bibliothèque native. Tester le bundle signé avec Play App Signing sur le canal interne et examiner le rapport de pré-lancement.
- Préparer une icône 512 × 512, un visuel 1024 × 500 et au moins deux captures réelles du téléphone. Préférer quatre vues portrait de 1080 × 1920 pour la mise en avant. Masquer toute donnée personnelle en utilisant des comptes de démonstration.
- Si le compte développeur est personnel et créé après le 13 novembre 2023, prévoir au moins 12 testeurs inscrits au test fermé sans interruption pendant 14 jours avant la demande d’accès à la production. Confirmer les exigences du compte dans la console.

## App Store

- Utiliser Xcode 26 ou supérieur avec le SDK iOS 26 ou supérieur. Enregistrer les identifiants de l’app et de Live Activity, les profils et les capacités. Valider l’archive de distribution dans Xcode et installer avec TestFlight.
- Essayer la navigation native, l’écran de reprise et les activités de livraison sur un appareil compatible. L’app s’appuie sur une vue Web. L’utilité native reste soumise à l’examen de la règle 4.2. La connexion intégrée iOS utilise les méthodes propres à Revant. Réévaluer la règle 4.8 avant de proposer un fournisseur social sur iOS.
- Icône opaque de 1024 × 1024. Capturer l’app en fonctionnement sur iPhone 6,9 pouces (par exemple 1320 × 2868) et iPad 13 pouces (2064 × 2752). Prévoir 1 à 10 captures par format requis. Vérifier les dimensions dans App Store Connect.

## Notes en anglais pour les équipes de revue

> Revant is a marketplace for physical goods in Niger. Browse the catalog, open a product, and use the buyer account supplied in the private review fields to save an item or message a seller. Use the separate seller account to manage listings. No purchase is needed to review these flows. Report an item from its detail page or a message from the conversation. Block or unblock users from the conversation and account settings. For account deletion, open Mon compte, choose Supprimer mon compte and enter SUPPRIMER MON COMPTE. Requests can be withdrawn before review begins. Staff process the request within 14 days of identity verification. Use the dedicated disposable review account for this flow.

Compléter ces notes avec les chemins et les éventuelles restrictions de la version soumise. Ne fournir aucun accès administrateur.

## Références à relire au moment du dépôt

- Google Play — [API cible](https://support.google.com/googleplay/android-developer/answer/11926878?hl=fr), [données utilisateur](https://support.google.com/googleplay/android-developer/answer/10144311?hl=fr), [suppression](https://support.google.com/googleplay/android-developer/answer/13327111?hl=fr), [modération](https://support.google.com/googleplay/android-developer/answer/12923286?hl=fr), [tests fermés](https://support.google.com/googleplay/android-developer/answer/14151465?hl=fr), [visuels](https://support.google.com/googleplay/android-developer/answer/9866151?hl=fr).
- Apple — [règles de revue](https://developer.apple.com/app-store/review/guidelines/), [SDK](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a), [confidentialité](https://developer.apple.com/app-store/app-privacy-details/), [suppression](https://developer.apple.com/support/offering-account-deletion-in-your-app/), [captures](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/).
