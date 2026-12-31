# Revant Local pour Android

Ce client Android Kotlin et Jetpack Compose est indépendant du projet Capacitor de `../revant`. Il appelle le catalogue public, la messagerie et la commande invité de Revant en HTTPS. Il ne contient ni écran WebView ni clé de serveur.

## Installer la version d’essai

L’APK `preview` utilise l’identifiant `ne.revant.marketplace.mobile.local`, une signature de test et les architectures ARM 32 et 64 bits. Android 8 ou plus récent est nécessaire. La version de test peut cohabiter avec l’ancienne application Revant. Les clés temporaires de compilation peuvent changer entre deux exécutions GitHub. Une désinstallation efface les données locales de l’application. La signature officielle pour Google Play reste à configurer.

Avec le SDK 36, JDK 21, Gradle 8.14.3 et Node 22, depuis ce dossier, exécuter `node prepare.mjs` puis `gradle testDebugUnitTest assemblePreview`. Le fichier APK se trouve sous `build/outputs/apk/preview`. Le workflow Revant Android natif vérifie sa signature. Pour l’émulateur x86, utiliser `gradle assembleDebug`.

## Ce qui fonctionne dans cette version

- Le catalogue vient de `/api/products/feed`. Le cache de démarrage est complété par le téléchargement du catalogue dans « Mon espace ». Cette action parcourt toutes les pages et enregistre les photos publiques Revant de 20 Mo maximum chacune. La copie est consultable et interrogeable hors connexion. Le stock et le prix restent à vérifier en ligne.
- La lecture d’une référence dans une image sélectionnée repose sur le modèle de reconnaissance de texte latin intégré à ML Kit. Seul le texte choisi alimente la recherche.
- Les favoris, le panier et les 30 dernières confirmations de commande restent dans le stockage privé local. La sauvegarde Android est désactivée. Les coordonnées de livraison sont transmises au serveur à la commande et ne sont pas stockées dans l’historique local.
- La soumission envoie une vraie commande invité à `/api/native/guest`. Le serveur vérifie le panier et utilise la transaction existante. Les frais de livraison restent à confirmer par la boutique avant paiement.
- Les couleurs et l’affichage sont propres à l’installation. Les outils de gestion des ventes et de livraison et les notifications push restent à intégrer à ce client. L’interface est en français et affiche la devise de vente.
- Messages permet de se connecter par e-mail ou Google avec PKCE, de choisir une boutique active et de converser via `/api/native/messages`. Le vendeur peut répondre depuis Discussions. Les réponses sont actualisées au premier plan. La session, les aperçus, les 60 derniers messages des fils consultés et les brouillons sont chiffrés avec une clé Android Keystore. Se déconnecter les efface du téléphone. Une coupure laisse le brouillon disponible, sans envoi automatique.

Les essais Robolectric utilisent des données fictives sans envoi de message ni commande à une boutique réelle. Sur appareil physique, contrôler la rotation, le retour après interruption, les performances sur réseau lent et l’import d’image. Utiliser un environnement de recette pour passer une commande d’essai.
