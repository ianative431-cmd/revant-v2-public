# Distribution de Revant

Les builds de validation utilisent le numéro 2 et la version 1.0.0. Pour une distribution, choisir un numéro supérieur à celui déjà utilisé sur chaque boutique. L’identifiant public de l’application est `ne.revant.marketplace`. La clé de signature et les fichiers Firebase privés restent en dehors du dépôt.

## Android

1. Avec Node 22, JDK 21 et le SDK Android, ouvrir `android-apps/revant`, lancer `npm ci` puis `npm run add:android` si le projet natif est absent.
2. Placer la configuration Android du projet Firebase dans `android/app/google-services.json`. Sur Render, configurer les variables `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` et `FCM_PRIVATE_KEY` pour le même projet. Le relais authentifié requiert le secret partagé `NOTIFICATION_WEBHOOK_SECRET`.
3. Fournir par le gestionnaire de secrets du poste de compilation `REVANT_KEYSTORE` (chemin), `REVANT_KEY_ALIAS`, `REVANT_STORE_PASSWORD`, `REVANT_KEY_PASSWORD` et `REVANT_BUILD_NUMBER`. Utiliser la clé d’envoi de l’application existante.
4. Exécuter `npm run bundle:release`. L’archive signée est générée sous `android/app/build/outputs/bundle/release/`. La transférer d’abord sur le canal de test interne Play. L’APK de débogage et le bundle de validation de la CI sont destinés aux essais de compilation.

## iOS

1. Sur un Mac avec Xcode 26 ou supérieur et XcodeGen, configurer les certificats et profils pour l’application et l’extension `ne.revant.marketplace.LiveActivity`, avec les droits Push Notifications de l’application.
2. Renseigner `REVANT_APPLE_TEAM` et `REVANT_BUILD_NUMBER`, puis exécuter `bash ios-apps/revant/release.sh`. L’archive IPA est exportée localement sous `ios-apps/revant/build/`.
3. Renseigner dans Render `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID` et `APNS_ENVIRONMENT=production` pour TestFlight. Utiliser une installation de développement séparée pour le mode sandbox.
4. Vérifier la fiche App Store, les déclarations de confidentialité, les captures et la checklist dans `ios-apps/revant/APP_STORE_READINESS.md` avant toute soumission.

## Recette sur appareils physiques

Avec des comptes de test dédiés, vérifier sur Android et iPhone l’autorisation, le refus puis la réactivation, le test personnel depuis les réglages, l’ouverture de la bonne page en arrière-plan, les préférences par catégorie et la déconnexion. Contrôler les notifications privées sur écran verrouillé. Vérifier en connexion faible le panier, une proposition de livraison gratuite et une payante, la lecture d’une story et le retour à l’accueil. Tester les achats en environnement marchand de test isolé suivant `src/server/services/payments/README.md`. Aucun script de cette livraison ne soumet automatiquement l’application à une boutique.
