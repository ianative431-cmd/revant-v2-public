# Alertes Revant

Une insertion dans la boîte `notifications` appelle la fonction Supabase `dispatch-user-notification` via le déclencheur `trg_dispatch_notification_push`. Cette fonction respecte les préférences, envoie les alertes Web Push, puis délègue les applications natives à `/api/internal/notifications/push`. Le relais utilise Firebase Cloud Messaging sur Android et APNs sur iOS. Une campagne promotionnelle exige un accord explicite. Le contenu des messages et les codes de remise restent dans Revant.

## Essai personnel

1. Ouvrir [Notifications](https://revant-v2-ui-premium.onrender.com/compte/notifications) dans Chrome Android. Sur iPhone ou iPad compatible, utiliser Safari, Partager, Sur l’écran d’accueil, puis lancer l’application Web depuis son icône.
2. Se connecter, sélectionner « Activer sur ce téléphone », autoriser les notifications et lancer « Tester mes alertes ». Les préférences « Notifications push » et « Informations Revant » doivent être actives. Le test est limité à deux demandes par tranche de cinq minutes.
3. Vérifier le centre de notifications de l’appareil et toucher l’alerte pour rouvrir Revant. Vérifier aussi depuis un second appareil du même compte, la première application fermée.
4. Désactiver sur un seul appareil et vérifier que les autres restent inscrits. Tester ensuite le refus, la réactivation et la déconnexion.

Un test enregistré dans la boîte ne prouve pas l’envoi. La fonction écrit uniquement le résultat agrégé des prestataires dans les données du test. Elle ne conserve aucun jeton dans ce résultat. Cette mise à jour ne crée pas une deuxième alerte. La page consulte le statut du test du compte connecté pendant une durée limitée. Le navigateur peut aussi confirmer localement l’affichage au moyen du service worker. Seul l’utilisateur peut confirmer qu’il l’a vue.

## Configuration de production

- Web Push utilise la clé publique du même service Supabase que l’envoi. Vérifier l’accès public à `/api/notifications/vapid-public-key`, le service worker `/sw.js`, les autorisations du site et la disponibilité de la fonction. Le déploiement de la fonction inclut `index.ts`, `deno.json` et `../_shared/alert-policy.mjs`. Si le déploiement est à plat, adapter l’import à `./alert-policy.mjs`.
- Android demande l’application Firebase `ne.revant.marketplace`, une compilation avec son fichier de configuration et les variables serveur FCM du même projet. Pour une compilation de test manuelle dans GitHub Actions, le processus Android utilise le secret de dépôt `REVANT_GOOGLE_SERVICES_JSON_BASE64`. Une compilation de pull request exclut Firebase.
- iOS demande une application signée avec la capacité Push Notifications, une clé APNs côté serveur, l’environnement correspondant et une installation sur un véritable appareil. Les étapes et les noms de variables sont dans [MOBILE_RELEASE.md](../../../../MOBILE_RELEASE.md).
- Le relais natif requiert la configuration partagée de `NOTIFICATION_WEBHOOK_SECRET` entre la fonction d’envoi et le service public Render. Ne jamais exposer de secret dans une réponse, une capture ou le dépôt.
