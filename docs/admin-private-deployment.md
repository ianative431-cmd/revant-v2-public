# Déploiement privé de l'administration Revant

## Périmètre

Cette séparation concerne exclusivement le Super Admin, l'Admin et les collaborateurs. La marketplace acheteurs/vendeurs reste sur son déploiement Internet habituel.

## Modes de déploiement

Définir `REVANT_DEPLOYMENT_MODE` sur chaque instance :

- `marketplace` : bloque les pages et API d'administration (`/admin`, `/admin-connexion`, `/admin-invitation`, `/api/admin`). C'est le mode destiné au service public Render.
- `admin-private` : n'autorise que les surfaces d'administration, les ressources statiques et les quelques routes partagées indispensables à la session et aux notifications administratives. Les routes de la marketplace répondent 404.
- `combined` : conserve l'ancien comportement et doit rester réservé au développement local/transitoire. Ne pas l'utiliser en production après bascule.

Un mode inconnu bloque les requêtes. **En production, si `REVANT_DEPLOYMENT_MODE` est absent ou vide, l'application choisit automatiquement `marketplace`** : une variable oubliée ne doit jamais réexposer l'interface Admin. En développement local, l'absence de variable conserve `combined`.

## Frontière réseau obligatoire

Le mode `admin-private` est un filtre de surface applicative, pas à lui seul une protection réseau. L'instance Admin doit être installée sur le serveur contrôlé par Revant, liée à localhost ou à l'interface VPN, derrière un reverse proxy accessible uniquement depuis le réseau local/VPN (WireGuard ou Tailscale). Le pare-feu du serveur doit refuser les connexions entrantes depuis Internet public. Ne jamais publier le port Next.js directement sur une adresse WAN.

## Ordre de bascule sans interruption

1. Préparer le serveur privé et son accès VPN.
2. Déployer le même commit avec `REVANT_DEPLOYMENT_MODE=admin-private` sur ce serveur et vérifier les connexions, les Server Actions, les fichiers, les notifications et les flux MFA.
3. Vérifier depuis un appareil hors VPN que l'instance privée est inaccessible, puis depuis le VPN qu'elle fonctionne.
4. Seulement après ces vérifications, définir `REVANT_DEPLOYMENT_MODE=marketplace` sur Render et déployer la marketplace. L'interface Admin publique disparaît alors de Render, sans modifier les pages acheteurs/vendeurs.
5. Conserver un retour arrière documenté jusqu'à validation complète.

## Données et services externes

Cette séparation ne migre pas à elle seule Supabase. Tant que le projet utilise Supabase Cloud, les appels d'authentification et de base de données de l'Admin passent par Internet, même si l'interface Admin n'est pas publiquement accessible. Si l'exigence devient « aucune donnée administrative ne transite par Internet », il faudra une migration distincte de la base et de l'authentification vers le serveur privé, avec synchronisation contrôlée des données marketplace nécessaires.

Le service worker Admin actuel met en cache un écran de secours et des ressources hors ligne ; il ne constitue pas une copie complète de l'application ni une base de données locale de production.
