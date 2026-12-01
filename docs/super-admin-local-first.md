# Super Admin Revant — local-first

## Décisions
- Connexion quotidienne indépendante de Google : nom d’utilisateur et clé secrète personnelle unique de 256 bits, sans mot de passe séparé à saisir.
- Supabase Auth reste l'unique autorité d'authentification : la clé secrète aléatoire de 256 bits est utilisée comme mot de passe Supabase et son empreinte salée est conservée dans le registre privé d'identité pour lier le nom d’utilisateur au compte. Aucun mot de passe distinct n'est demandé à l'utilisateur au quotidien.
- Première configuration : authentification temporaire avec le compte Supabase déjà doté du rôle `super_admin`, puis inscription et vérification d'un facteur TOTP. Google OAuth n'est pas proposé dans les écrans Super Admin.
- MFA TOTP et appareil approuvé obligatoires pour le Super Admin ; les gardes serveur et la migration AAL2 doivent être actifs avant l'ouverture de la production.
- Chaque navigateur possède un cookie de confiance HttpOnly, Secure en production, SameSite=Strict. Le premier appareil est approuvé pendant la configuration ; les suivants attendent une validation depuis un appareil déjà approuvé. Révocation disponible dans Sécurité → Appareils.
- Les rôles acheteur/vendeur et leur connexion Google ne sont pas modifiés.

## Identité visuelle
Palette issue du fichier Drive `Palette super admin` : `#171013`, `#203426`, `#485330`, `#687650`. Le logo dédié fourni dans Drive est utilisé pour l'espace privé et son manifeste installable.

## PWA dédiée
- Manifeste `public/admin/manifest.webmanifest` et service worker `public/admin/sw.js`, portée limitée à `/admin/`.
- Le service worker ne met jamais en cache les pages authentifiées, API, commandes, données personnelles ou réponses administratives. Il ne conserve qu'une page hors ligne générique et le logo.
- Installation après déploiement et migration : ouvrir `/admin/`, puis utiliser « Installer l'application » dans le menu du navigateur sur Android/Chrome ou l'option d'installation de la barre d'adresse sur ordinateur.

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

- Le service worker conserve uniquement l’écran statique hors ligne et les deux scripts nécessaires au coffre. Il ne met jamais en cache les pages authentifiées, les réponses API, les sessions ou les données administratives du serveur.
- Le coffre local utilise IndexedDB avec chiffrement AES-256-GCM et une clé dérivée de la phrase secrète de l’appareil par PBKDF2-SHA-256 (310 000 itérations). La clé n’est conservée qu’en mémoire et le coffre se verrouille automatiquement après dix minutes sans accès.
- L’archive hors ligne conserve au maximum 40 campagnes d’information (`notification_type = system`) déjà chargées en ligne : titre, texte, date, audience et métadonnées d’affichage. Les campagnes promotionnelles ne sont pas incluses. Aucune collecte nouvelle n’est possible hors connexion.
- La file locale accepte les demandes de suspension/réactivation d’un compte. Elle ne contient que l’identifiant cible, l’état demandé, le motif et un identifiant d’action ; elle est chiffrée dans le coffre. L’interface précise que le compte n’est pas encore bloqué globalement.
- À la reconnexion, la synchronisation s’exécute depuis une session Super Admin AAL2 sur un appareil approuvé, avec la permission `users.manage`. Le serveur relit d’abord l’état du profil ; si l’état demandé est déjà atteint, il confirme sans rejouer la mutation. Sinon, il appelle le RPC existant `admin_set_user_suspension`. Le changement n’est considéré effectif qu’après réponse positive du serveur.
- Les actions financières, les paiements, les retraits, les remboursements, les changements de rôle/permission, les révocations globales et les suppressions restent strictement en ligne.
- La synchronisation est déclenchée lorsque le portail est ouvert et redevient visible, lors du retour réseau ou manuellement. Safari/iPadOS ne garantit pas l’exécution d’une synchronisation en arrière-plan lorsque la PWA est fermée ; il ne faut donc pas présenter cette fonction comme une synchronisation garantie en arrière-plan.
- Les archives et demandes locales sont propres à chaque appareil. La perte des données du navigateur ou de la phrase secrète peut rendre le contenu local irrécupérable. Aucun jeton d’authentification, mot de passe, document KYC, détail de paiement, commande ou donnée personnelle de profil n’est conservé dans le coffre.
