# Revant — séparation des surfaces privées

## Modes de déploiement

Chaque service Render doit utiliser le même commit applicatif, mais un mode explicite :

| Service | `REVANT_DEPLOYMENT_MODE` | Routes privées |
|---|---|---|
| Marketplace | `marketplace` | Aucune route administrative |
| Gestion Admin | `admin-private` | Tableau Admin, connexion Admin, invitations et API Admin |
| Super Admin | `super-admin-private` | Tableau privé, connexion/configuration Super Admin et API nécessaire au tableau |

En production, l'absence de `REVANT_DEPLOYMENT_MODE` retombe volontairement sur `marketplace`. Un mode inconnu bloque toutes les routes. Le mode `combined` est réservé au développement local.

Les contrôles de routes sont effectués dans `src/proxy.ts` avant le traitement de la requête. Les Server Actions de connexion vérifient également le périmètre côté serveur : un formulaire modifié par le navigateur ne peut pas utiliser le mauvais type de compte.

## Limite d'isolation actuelle à connaître

Ces modes séparent les surfaces HTTP et les cookies de session par origine Render. Ils ne créent PAS, à eux seuls, trois fournisseurs d'identité ni trois bases de données indépendantes. Les services privés utilisent encore le projet Supabase Revant existant et les fonctions serveur qui y sont associées. Les rôles, permissions, vérifications de session et RLS restent obligatoires.

Ne pas présenter cette étape comme une isolation cryptographique complète des bases ou des fournisseurs d'identité. Pour obtenir des domaines d'identité et des rôles PostgreSQL réellement indépendants, une migration dédiée est nécessaire ; elle ne doit pas être simulée en changeant simplement une URL.

## Configuration Render

Créer deux nouveaux Web Services depuis le dépôt `ianative431-cmd/revant-v2-public`, branche `main`, région Frankfurt, runtime Node :

- `revant-admin-private` : `npm install && npm run build`, puis `npm run start -- -H 0.0.0.0 -p $PORT`, mode `admin-private`.
- `revant-super-admin-private` : mêmes commandes, mode `super-admin-private`.

Le service Marketplace existant reste le service de production public et conserve `REVANT_DEPLOYMENT_MODE=marketplace`. Ne pas changer son mode pour le rendre combiné.

Chaque nouveau service doit avoir son propre hôte Render. Ne pas configurer de cookie `Domain` partagé entre les hôtes. Définir `NEXT_PUBLIC_SITE_URL` sur l'URL de chaque service.

## Variables d'environnement

Recopier les valeurs requises depuis le service existant via le tableau de bord Render, sans les afficher dans les journaux ni dans le dépôt. Les noms observés sur le service Marketplace actif sont :

- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_URL`
- `NOTIFICATION_WEBHOOK_SECRET`
- `REVANT_SUPER_ADMIN_BOOTSTRAP_TOKEN_SHA256`
- `WEB_PUSH_VAPID_PRIVATE_KEY`
- `WEB_PUSH_VAPID_PUBLIC_KEY`
- `WEB_PUSH_VAPID_SUBJECT`

Ajouter sur chaque service privé sa variable `REVANT_DEPLOYMENT_MODE` avec la valeur du tableau ci-dessus. Ne jamais copier de valeurs secrètes dans GitHub, dans ce fichier ou dans une conversation.

Configurer `REVANT_SUPER_ADMIN_KEY_RECOVERY_TOKEN_SHA256` sur le service Super Admin uniquement, selon le [guide de récupération](./super-admin-key-recovery.md).

## Contrôles obligatoires avant bascule

1. Exécuter `npm test`, `npm run lint` et `npm run build`.
2. Vérifier que Marketplace renvoie 404 pour `/admin`, `/admin-connexion`, `/super-admin-connexion`, `/revant-gestion` et `/revant-maitre`.
3. Vérifier que le service Admin renvoie 404 pour les routes Super Admin et les routes Marketplace.
4. Vérifier que le service Super Admin renvoie 404 pour `/admin-connexion`, `/revant-gestion`, `/admin-invitation` et les routes Marketplace.
5. Vérifier les connexions valides, les connexions de périmètre incorrect, les comptes suspendus, les permissions d'équipe, la révocation d'invitation et les sessions sur chaque hôte.
6. Vérifier que les cookies de session ne sont jamais envoyés entre les trois hôtes.
7. Vérifier le Marketplace après les deux déploiements privés. Ne jamais rediriger le trafic Marketplace vers un service privé.

Les nouveaux services ne doivent être annoncés comme opérationnels qu'après ces vérifications. Un service qui démarre mais n'a pas ses variables requises n'est pas un déploiement validé.
