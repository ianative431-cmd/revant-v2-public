# Revant — arrêt d’urgence et reprise

## Périmètre et conditions de livraison

Cette version exige le verrou PostgreSQL et le facteur TOTP Supabase. **Installer le code web avant la base et son contrôle PostgREST rendrait les trois sites indisponibles.** Une lecture impossible, un délai dépassé, une valeur inattendue ou un contrôle absent provoquent une réponse 503 sans cache. Seul un arrêt confirmé ajoute l’en-tête `X-Revant-Maintenance: active`.

Avant toute migration en production, chaque responsable doit disposer de sa propre connexion PostgreSQL de secours, distincte de la connexion à l’administration Revant et protégée par un second facteur. Faire confirmer par chacun le résultat de `select session_user, current_user;` depuis son poste. Deux accès au même éditeur SQL agissant tous deux sous le compte postgres ne représentent qu’une seule identité. Ne transmettre ni mot de passe ni clé. Associer et vérifier le facteur TOTP du Super Admin sur la version préparatoire avant de poursuivre.

1. Sur une copie isolée, suivre `supabase/MIGRATION_HISTORY.md`. Ne pas lancer de migration globale. Comparer les schémas de profils, rôles, autorisations administratives, stockage et sessions Auth. Sauvegarder la configuration et tester une restauration avant tout changement réel. Les trois sites doivent utiliser le même projet Supabase et les mêmes valeurs publiques à la compilation et à l’exécution.
2. Activer TOTP dans Auth. Prévoir une procédure de récupération supervisée en cas de perte du facteur. Utiliser des comptes de test distincts pour le propriétaire et l’équipe. Vérifier les codes d’inscription, de reconnexion et de renouvellement sur chaque domaine privé. La vérification ajoute une étape à la connexion existante et conserve ses règles de clé et de session.
3. Appliquer uniquement `supabase/migrations/20261230160000_emergency_gate.sql`. Contrôler les droits de la fonction propriétaire sur les tables Auth et la politique restrictive de Storage. Le schéma `revant_security` doit rester hors des schémas exposés. Laisser les contrôles existants en place.
4. Examiner la configuration effective de PostgREST. Sur un projet dédié sans contrôle préalable, installer d’abord `supabase/ci/emergency-transition.sql` pour conserver la compatibilité avec les anciennes connexions. Après mise à niveau des deux espaces privés, vérification du second facteur et contrôle des sessions, appliquer `supabase/ci/emergency-hook.sql` pour exiger aussi AAL2 sur les RPC administratives. Si un contrôle existe, intégrer les deux appels dans une fonction privée après revue. Ne jamais écraser un contrôle existant. Vérifier que `revant_access_state` répond exactement `open` par l’API REST avec clé publique, session authentifiée et rôle serveur. La fonction de contrôle doit voir le chemin interne `/rpc/revant_access_state`. Une lecture SQL directe hors de PostgREST ne suffit pas.
5. Préparer et tester deux connexions PostgreSQL personnelles, directes, indépendantes et protégées par MFA en dehors des trois sites. Chaque connexion doit conserver son propre `session_user`. Exclure les comptes de service, les comptes partagés et les connexions anonymes. Donner à chacun uniquement USAGE sur le schéma privé, SELECT sur `revant_security.gate` et EXECUTE sur `revant_security.approve_resume(uuid)` et `revant_security.verify_recovery()`. Ne pas accorder de droits d’écriture. Chaque responsable exécute `select revant_security.verify_recovery();` depuis sa connexion personnelle après la recette. Le serveur et la base refusent l’arrêt tant que deux accès distincts ne sont pas vérifiés. Renouveler ces vérifications tous les 90 jours. Une révocation du droit de reprise invalide immédiatement la vérification. Une vérification expirée ne bloque jamais la réouverture d’un incident en cours.
6. Déployer les sites et la fonction de notifications en préproduction. Suivre les mesures de délai et de charge des lectures supplémentaires. Configurer une supervision externe par connexion directe avec `LISTEN revant_alert`, lecture durable des événements et contrôle des trois origines. Les notifications PostgreSQL seules ne garantissent aucune livraison. Utiliser un canal indépendant de la diffusion Revant.
7. Exécuter la recette ci-dessous avant tout passage en production. Prévoir un retour à la version antérieure si un prérequis échoue. Ne retirer aucun contrôle pendant un incident en cours.

## Couper

Dans **Super Admin → Sécurité → Arrêt d’urgence**, entrer un nouveau code si le dernier date de cinq minutes ou davantage. La vérification ne déclenche rien. **Couper tous les accès** est immédiat et ne demande pas de seconde confirmation. La demande ne peut pas être mise en attente hors ligne. Le serveur vérifie l’origine, le rôle, les autorisations, la preuve propriétaire, la session et le code récent.

Le verrou, l’événement et la révocation des autorisations de l’équipe sont enregistrés dans la même transaction. Le message « Verrou activé en base » indique une relecture positive. Il faut encore vérifier chaque domaine. Une absence de confirmation peut suivre un délai réseau après validation en base.

Depuis le canal indépendant, vérifier les trois origines HTTPS sans transmettre de cookies.

```sh
node scripts/check-emergency.mjs stopped "$BOUTIQUE" "$ADMIN" "$SUPER_ADMIN"
```

En cas de désaccord, garder le verrou et isoler le domaine concerné chez l’hébergeur. Un écran actif et connecté vérifie aussi la coupure toutes les 30 secondes et au retour au premier plan. Les requêtes métier sont filtrées côté serveur dès la lecture du verrou.

## Reprendre

1. Conserver les preuves, corriger la cause et révoquer les secrets concernés. Suspendre les traitements externes. Rapprocher chaque opération déjà transmise avant de rejouer un événement. Ne jamais relancer aveuglément un paiement.
2. Examiner en lecture seule les données, les événements et les sauvegardes depuis le canal de secours. Relever l’UUID courant avec `select incident from revant_security.gate where singleton;`. Faire confirmer cet identifiant par les deux responsables.
3. Chacun exécute séparément la commande suivante sur sa propre connexion SQL avec validation immédiate de la transaction. Remplacer la valeur par l’identifiant courant.

```sql
select revant_security.approve_resume('<UUID incident>'::uuid);
```

Le premier accord renvoie faux. Deux identités distinctes dans une fenêtre de 15 minutes rouvrent le service. Une seconde approbation du même responsable ne suffit pas. Aucune réouverture automatique. La réouverture concerne les trois sites ensemble.
4. Relancer le contrôle avec `open`. Confirmer le refus des anciennes sessions et le fonctionnement des nouvelles connexions. Reprendre progressivement les traitements externes en surveillant les doublons. Le mode public en lecture seule reste à construire.

## Recette reproductible

- Sur une base PostgreSQL jetable avec privilèges de test, exécuter avec arrêt à la première erreur les fichiers `supabase/ci/emergency-bootstrap.sql`, la migration, `supabase/ci/emergency-hook.sql`, puis `supabase/ci/emergency.test.sql`. Le bootstrap crée des rôles fictifs. Ne jamais l’exécuter sur Supabase.
- Exécuter `npm ci`, `npm audit --include=dev --audit-level=moderate`, `npm run lint`, `npm test`, `npm run build` et `node scripts/check-security-headers.mjs`. Le dernier contrôle utilise un faux service REST local.
- En préproduction, vérifier deux comptes vendeurs, un client, un Admin et le Super Admin. Tester un redémarrage, un incident réseau, une opération de paiement fictive, un export et une notification en cours. Contrôler le refus des anciennes sessions après rotation du jeton. Vérifier les journaux et l’absence de données sensibles. Chronométrer la coupure et la reprise.

## Limites techniques

Le contrôle PostgREST couvre les appels REST et RPC, y compris ceux du rôle serveur. Des politiques restrictives couvrent les accès soumis à RLS sur Storage et les notifications Realtime. Les autorisations d’équipe sont révoquées et les sessions Auth antérieures à la reprise sont refusées à ces frontières. Le fournisseur Auth reste indépendant. Ce mécanisme ne supprime pas les jetons chez le fournisseur.

Les fichiers déjà téléchargés, caches hors ligne, objets publics, liens signés encore valides, connexions Realtime externes, tâches SQL directes et opérations déjà acceptées par un prestataire demandent des contrôles dédiés. Vérifier la politique de nouvelle tentative de chaque webhook recevant une réponse 503. Les sauvegardes et les accès SQL de secours restent indépendants de l’application.
