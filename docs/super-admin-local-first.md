# Super Admin Revant — local-first

## Installation sur le téléphone

Depuis le téléphone, ouvrir [Revant Super Admin](https://revant-super-admin-private.onrender.com/admin/offline.html) en mode normal. Choisir « Installer sur ce téléphone ». Sur Android, suivre la demande de Chrome ou utiliser le menu ⋮ puis « Ajouter à l’écran d’accueil ». Sur iPhone, utiliser Safari, Partager, puis « Sur l’écran d’accueil ». Lancer une première fois depuis l’icône avec Internet et attendre « Prêt hors ligne ». Créer le coffre dans l’application installée, car le navigateur et l’application peuvent avoir des stockages distincts.

- Le bouton Tableau de bord ouvre le portail privé. La connexion et les autorisations sont contrôlées par le serveur. Un second facteur TOTP déjà associé reste obligatoire. Voir [les règles d’accès](../SECURITY.md).
- Le coffre est facultatif. Sa phrase secrète (12 à 128 caractères) est indépendante de la clé de connexion. Le coffre se verrouille après dix minutes d’inactivité et quand l’application passe en arrière-plan. Sauvegarder le brouillon avant de quitter l’écran.
- Hors connexion, créer, modifier ou supprimer des brouillons d’annonces et lire les informations déjà archivées. Utiliser uniquement des contenus non sensibles. Les modifications locales ne se synchronisent pas entre appareils.
- En ligne, ouvrir Messages, choisir « Reprendre un brouillon », déverrouiller le coffre, sélectionner un texte puis vérifier la catégorie et les destinataires. Une confirmation explicite reste nécessaire, y compris après le retour du réseau. La copie locale reste disponible jusqu’à sa suppression.
- Pour actualiser l’archive, ouvrir Notifications dans le portail, puis déverrouiller le coffre depuis le menu « En ligne ». Le stockage local peut disparaître en cas de nettoyage du navigateur ou de suppression de l’application.

## Installation web

Le manifeste conserve l’identité `/admin` sur le domaine privé et lance `/admin/offline.html`. Sa portée couvre le domaine privé pour que la connexion et la vérification en deux étapes restent dans la même fenêtre. Le service worker reste limité au préfixe `/admin`. Il ne conserve que les fichiers statiques de l’accueil, sans identifiants. Les pages privées et les réponses API ne sont jamais placées dans ce cache. Le portail applique les permissions habituelles à chaque requête.

## Tranche Android locale — implémentée dans la branche de fonctionnalité
- L'application Super Admin Capacitor embarque maintenant son propre écran local ; elle n'attend plus le chargement initial de Render pour s'ouvrir.
- Un coffre local distinct de Supabase permet de créer/déverrouiller/verrouiller un espace de brouillons sur chaque installation.
- Les brouillons sont chiffrés côté appareil avec Web Crypto (AES-256-GCM, clé dérivée PBKDF2-SHA-256) et conservés dans IndexedDB sous forme chiffrée. Verrouillage automatique après 10 minutes.
- L'écran affiche l'état réseau et ouvre le vrai portail Super Admin en ligne lorsque la connexion est disponible.
- Cette tranche ne synchronise pas les brouillons, n'enregistre pas encore les appareils dans Supabase et ne donne aucun pouvoir serveur hors ligne. Le coffre local n'est pas le compte Super Admin.

## Limites et sécurité
- Ne stocker dans le coffre local que des brouillons non sensibles : jamais de données personnelles, KYC, commandes, paiements, retraits, identifiants, mots de passe ou jetons.
- Les paiements, retraits, KYC, rôles et actions irréversibles restent en ligne, après authentification et validation serveur.
- La synchronisation chiffrée/idempotente, l'enrôlement individuel des appareils, la révocation et les conflits restent à construire et tester avant de qualifier l'ensemble de « local-first synchronisé ».
- Les brouillons ne sont pas sauvegardés ailleurs : la perte des données de l'application ou de la phrase secrète locale peut les rendre irrécupérables.

## État des migrations Supabase — vérifié le 4 novembre 2026
- `20261103175324_super_admin_local_first_20261103` est appliquée sur le projet Revant. Les tables `super_admin_identities` et `super_admin_devices` existent, avec RLS activé et accès réservé au rôle serveur `service_role` ; aucune donnée d'identité ou d'appareil n'a encore été créée.
- `20261104222610_require_aal2_for_super_admin` est appliquée et vérifiée. Les fonctions `current_user_has_permission`, `has_any_admin_role` et `admin_operations_snapshot` exigent maintenant `aal2` pour le rôle `super_admin`, y compris à la frontière Postgres/RPC.
- `20261104222948_require_aal2_for_associate_and_payout_rpcs` est appliquée et vérifiée. Les fonctions publiques/privées de gestion du rôle associé et la fonction privée de traitement des retraits imposent aussi `aal2` lorsque l’acteur est `super_admin` ; les rôles `admin` et `finance_admin` conservent leurs règles existantes.
- Les deux fichiers correspondants ont été retirés de `pending_migrations` et l'AAL2 est conservée sous son numéro réel dans `supabase/migrations/` pour garder l'historique du dépôt aligné sur la base.
- Le coffre local chiffré et une première file de demandes de suspension sont maintenant implémentés pour la PWA Super Admin. Les opérations financières, retraits, KYC, rôles, permissions et actions irréversibles restent en ligne et validées côté serveur.


## PWA Super Admin — archive et file locale

- Le service worker conserve uniquement l’écran hors ligne, ses scripts, son style, le manifeste, les icônes et la police. Il ne met jamais en cache les pages authentifiées, les réponses API, les sessions ou les données administratives du serveur.
- Le coffre local utilise IndexedDB avec chiffrement AES-256-GCM et une clé dérivée de la phrase secrète de l’appareil par PBKDF2-SHA-256 (310 000 itérations). La clé n’est conservée qu’en mémoire et le coffre se verrouille automatiquement après dix minutes sans accès.
- L’archive hors ligne conserve au maximum 40 campagnes d’information (`notification_type = system`) déjà chargées en ligne : titre, texte, date, audience et métadonnées d’affichage. Les campagnes promotionnelles ne sont pas incluses. Aucune collecte nouvelle n’est possible hors connexion.
- La file locale accepte les demandes de suspension/réactivation d’un compte. Elle ne contient que l’identifiant cible, l’état demandé, le motif et un identifiant d’action ; elle est chiffrée dans le coffre. L’interface précise que le compte n’est pas encore bloqué globalement.
- À la reconnexion, la synchronisation s’exécute depuis une session Super Admin AAL2 sur un appareil approuvé, avec la permission `users.manage`. Le serveur relit d’abord l’état du profil ; si l’état demandé est déjà atteint, il confirme sans rejouer la mutation. Sinon, il appelle le RPC existant `admin_set_user_suspension`. Le changement n’est considéré effectif qu’après réponse positive du serveur.
- Les actions financières, les paiements, les retraits, les remboursements, les changements de rôle/permission, les révocations globales et les suppressions restent strictement en ligne.
- La synchronisation est déclenchée lorsque le portail est ouvert et redevient visible, lors du retour réseau ou manuellement. Safari/iPadOS ne garantit pas l’exécution d’une synchronisation en arrière-plan lorsque la PWA est fermée ; il ne faut donc pas présenter cette fonction comme une synchronisation garantie en arrière-plan.
- Les archives et demandes locales sont propres à chaque appareil. La perte des données du navigateur ou de la phrase secrète peut rendre le contenu local irrécupérable. Aucun jeton d’authentification, mot de passe, document KYC, détail de paiement, commande ou donnée personnelle de profil n’est conservé dans le coffre.
