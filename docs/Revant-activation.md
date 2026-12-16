# Revant · Mise en service des notifications

Le code est prêt pour une recette isolée à partir de la révision Git `6f64de3`. Aucun envoi sur les comptes réels, aucune migration distante et aucune publication d’application n’ont été effectués. Le fonctionnement sur téléphone reste à confirmer avec des appareils de test et les identifiants du projet.

## Ce que reçoit chaque personne

| Événement | Règle de diffusion |
|---|---|
| Nouvelle commande | Une alerte par commande et par propriétaire de boutique, même si la commande contient plusieurs lignes. L’acheteur ne se notifie pas lui-même. |
| Message | Seul l’autre participant est prévenu. Le texte reste dans la conversation. |
| Commande, paiement, sécurité et livraison | Les alertes utilisent les préférences de la catégorie concernée. Le code de remise reste dans le centre de notifications. |
| Offres et parrainages | Chacun exige un accord explicite distinct. Les offres ont une priorité normale. |
| Test | L’utilisateur demande un test pour les appareils de son propre compte. Deux essais au maximum par période de cinq minutes. |

Le centre de notifications reste consultable quand les alertes sont coupées. Le réglage « Notifications push » concerne tous les appareils du compte. Les canaux Android sont séparés pour le mode silencieux. Le téléphone garde le dernier mot sur l’affichage, le son et les vibrations. Les alertes d’une même conversation ou commande utilisent le même identifiant de regroupement sur les canaux compatibles.

Les droits restent inchangés. Le studio sur le portail privé `/admin/notifications` exige un compte super-admin et une confirmation avant diffusion. Les nombres affichés correspondent aux enregistrements d’appareils. Une réponse positive d’Apple ou de Firebase signifie que le service a accepté la demande. Seule une vérification sur le téléphone confirme sa réception.

## 1. Choisir un environnement de recette

- Utiliser un projet Supabase de test, une origine HTTPS contrôlée et des comptes dédiés. Vérifier la configuration des URL dans Capacitor et dans `RevantWebView.swift`. Les valeurs du dépôt visent actuellement le site public Revant sur Render.
- Installer les dépendances à la racine avec `npm ci`. Conserver les paramètres du service existant. Le fichier `.env.example` liste les variables principales. Garder les clés privées dans les gestionnaires de secrets. Ne jamais les joindre à une conversation, à un ticket, au dépôt ou à une application mobile.
- Exécuter `npm test`, `npm run lint` et `npm run build`. Le service web doit prendre en charge Node.js et les requêtes HTTP/2 sortantes vers Apple. Garder les portails administratifs sur leurs déploiements privés.
- Définir un secret aléatoire distinct par environnement, par exemple 32 octets encodés en hexadécimal. Le serveur web l’utilise sous le nom `NOTIFICATION_WEBHOOK_SECRET`. Réutiliser le secret du projet si la chaîne existe déjà.

## 2. Relier Supabase, la fonction Edge et le serveur web

1. Contrôler la sauvegarde et les migrations précédentes. Le schéma de départ doit inclure `private`, Supabase Vault, `pg_net`, les préférences des livreurs, `notification_vapid_keys`, `check_rate_limit`, le registre iOS et le déclencheur `trg_dispatch_notification_push`. Vérifier que des déclencheurs ajoutés manuellement ne créent pas déjà les alertes vendeur ou conversation.
2. Sur la base de recette, appliquer une fois `supabase/migrations/20261216150000_marketplace_push.sql`. Elle crée le registre privé des appareils Android et les deux déclencheurs. Elle ne génère aucune notification rétroactive.
3. Dans Vault, définir `revant_notification_push_url` à `https://<projet>.supabase.co/functions/v1/dispatch-user-notification` et `revant_notification_push_secret` au secret commun. Conserver une seule entrée par nom.
4. Configurer le secret Edge `REVANT_NATIVE_RELAY_URL` avec l’URL HTTPS du **serveur web du même environnement** suivie de `/api/internal/notifications/push`. Ce serveur reçoit le secret commun. Vérifier le domaine avant le premier appel. La valeur de repli du dépôt vise le site public actuel. Vérifier aussi les variables Edge `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`.
5. Déployer le serveur mis à jour et la fonction Edge, en incluant `supabase/functions/_shared/alert-policy.mjs`. Depuis la racine, avec le bon projet sélectionné, la commande est `supabase functions deploy dispatch-user-notification --project-ref <projet> --no-verify-jwt`. La fonction vérifie elle-même le secret Bearer des POST dans Vault. Le GET fournit uniquement la clé publique Web Push. Vérifier qu’un POST sans secret reçoit un refus.
6. Contrôler `GET /api/notifications/vapid-public-key` sur le site. La fonction crée les clés VAPID en base à la première utilisation si elles manquent. Conserver les clés existantes pour préserver les abonnements. La fonction envoie les alertes Web et appelle le relais natif pour Android et iOS. Ne pas ajouter de second webhook vers ce relais.

## 3. Préparer les téléphones

### Android natif

Enregistrer le paquet `ne.revant.marketplace` dans Firebase et activer Firebase Cloud Messaging HTTP v1. Donner au compte de service le droit d’envoyer des messages FCM. Sur le **serveur web uniquement**, définir `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` et `FCM_PRIVATE_KEY` à partir de ce compte.

Dans `android-apps/revant`, exécuter `npm ci`, puis `npx cap add android` si le dossier Android n’existe pas. Placer le fichier **client** `google-services.json` dans `android/app/` avant `npx cap sync android`. Vérifier que la synchronisation annonce `@capacitor/push-notifications`. Lancer `npm run configure:deep-link` puis générer et signer l’application avec la chaîne Android du projet.

Le workflow GitHub **Build Android APKs** peut servir à la recette. Renseigner le secret `REVANT_GOOGLE_SERVICES_JSON_BASE64` avec le fichier client encodé en base64 et déclencher le workflow manuellement depuis une branche vérifiée. Il produit un APK de débogage. Sans fichier Firebase, le module est omis. Une application Android déjà installée sans ce module doit être mise à jour.

### iPhone natif

Activer Push Notifications pour `ne.revant.marketplace` dans Apple Developer et mettre à jour les profils de signature. Sur le serveur web, définir `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID` et `APNS_ENVIRONMENT`. Utiliser `sandbox` pour les profils de développement et `production` pour TestFlight ou l’App Store. Garder les environnements séparés.

Dans `ios-apps/revant`, générer le projet avec XcodeGen puis compiler et signer avec Xcode 26 ou ultérieur. Vérifier la capacité Push Notifications et la réception sur un iPhone. La permission est demandée sur action de la personne. Un appui sur une alerte ouvre une destination interne de Revant.

### Web et application web installée

Utiliser HTTPS. Sur iPhone à partir d’iOS 16.4, ajouter le site à l’écran d’accueil et l’ouvrir depuis cette icône. Dans Chrome sur Android, l’autorisation peut être accordée depuis le navigateur. Aucun fichier Firebase client n’est nécessaire pour ce parcours Web Push.

## 4. Vérifier avant ouverture

- Connecter un compte de recette. Ouvrir **Paramètres → Notifications → Régler les alertes sur mon téléphone**. Cocher « Notifications push » et « Informations Revant », enregistrer, puis autoriser l’appareil.
- Appuyer sur **Tester sur mes appareils**. Vérifier le centre Revant et la bannière sur le téléphone. Refaire l’essai écran verrouillé, puis vérifier la destination en appuyant sur la bannière.
- Avec deux comptes de recette, essayer une commande de plusieurs lignes et deux messages dans la même conversation. Vérifier le destinataire, l’absence de contenu privé et le regroupement. Tester aussi son désactivé, refus de permission, déconnexion et changement de compte.
- Désactiver « Messages » puis recommencer un échange. Le centre peut conserver l’événement, le téléphone ne doit pas alerter. Ne jamais utiliser une diffusion générale comme test.
- Si l’historique est vide, vérifier les événements en base et les avertissements des déclencheurs. Si l’historique est rempli sans alerte, contrôler les préférences, les permissions de l’appareil, les réponses de `pg_net`, les journaux Edge, puis les compteurs Web Push, Apple et Android du relais. Ne pas enregistrer de jeton complet ni de clé dans les journaux.
- Le relais actuel ne garantit aucune nouvelle tentative durable après une panne du fournisseur. Contrôler les échecs avant toute diffusion importante. Une interruption du canal push laisse le centre Revant disponible.

## Vérifications déjà réalisées

Compilation Next.js, vérification TypeScript, ESLint et tests Node. Parcours Chromium à 320, 390 et 1 440 px avec un catalogue fictif. Sur 20 changements de mode, le délai médian du clic au premier rappel de rendu après modification du thème était de 15,6 ms. Cette mesure locale ne mesure ni le chargement réseau ni l’INP des visiteurs.

La migration a été exécutée sur une base PostgreSQL embarquée avec un schéma de test réduit. Les tests ont couvert le dédoublonnage vendeur, les destinataires du chat et la restriction du registre Android. Les réponses de Firebase et de l’API de test ont été simulées. La synchronisation Capacitor et la syntaxe Swift ont été contrôlées. Les applications natives signées, le déploiement Edge et la réception sur appareil physique restent à valider.
