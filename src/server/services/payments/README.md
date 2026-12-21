# Revant Pay · essai de paiement acheteur

Le portefeuille lit les trois dernières commandes en cours du compte connecté. Les paiements réels, les cartes, les mouvements comptables, les remboursements réels et les versements restent désactivés. Le simulateur de la page **Paiements** des administrateurs disposant de `finance.view` ne modifie aucun réglage. Il arrondit une fois au franc le plus proche, hors livraison et frais du prestataire.

## Préparer un environnement de test isolé

1. Utiliser une copie de test de Revant et une base Supabase de test dotée des tables commandes, paiements et litiges. Vérifier l’historique des migrations et appliquer uniquement `20261221090000_revant_pay_sandbox.sql` sur cette copie. Le rôle serveur réserve la tentative et consulte cette table dédiée. Les rôles clients n’y ont aucun accès.
2. Préparer des comptes fictifs avec des commandes distinctes. Pour tester un montant de 13 500 XOF, utiliser par exemple une commande confirmée de 12 500 XOF avec 1 000 XOF de livraison. La commande doit appartenir au compte de test, sans litige ni paiement actif, et avoir une date de confirmation. Les frais à zéro sont considérés comme non confirmés. Le minimum commun est de 50 XOF.
3. Dans les variables serveur du site de test, activer `REVANT_PAY_SANDBOX=true`, renseigner `REVANT_PAY_TEST_BUYERS` avec les UUID des acheteurs de test séparés par des virgules et choisir explicitement **un seul** fournisseur via `REVANT_PAY_SANDBOX_PROVIDER`. Aucun basculement automatique. Laisser les réglages de paiement réels désactivés.
4. Configurer sur le compte de test du prestataire le rappel HTTPS vers `/api/revant-pay/webhook` sur la place de marché. Utiliser un secret de rappel dédié d’au moins 24 caractères. Ne communiquer aucune clé en messagerie, ne rien préfixer par NEXT_PUBLIC et ne pas journaliser les corps ou les URL de paiement.
5. Pour interroger les statuts en attente, appeler chaque minute `POST /api/revant-pay/reconcile` depuis un ordonnanceur de test avec un jeton Bearer distinct configuré dans `REVANT_PAY_RECONCILE_SECRET` (24 caractères minimum). Chaque passage traite au plus cinq demandes de plus d’une minute. Sans ordonnanceur, utiliser le bouton de vérification ou le rappel. Les demandes déjà confirmées peuvent être revérifiées à la réception d’un rappel de remboursement.

### Option GeniusPay

Choisir `geniuspay`. Renseigner `GENIUSPAY_SECRET_KEY_SANDBOX` avec la clé de test et `GENIUSPAY_WEBHOOK_SECRET_SANDBOX` avec le secret des rappels de test. Avant toute nouvelle tentative, le serveur demande à l’API de confirmer l’environnement du compte. Le parcours hébergé utilise le pays NE et la devise XOF, sans transmettre les coordonnées de l’acheteur. La clé d’idempotence est l’UUID de la tentative. Les statuts de création et les retours navigateur ne valent jamais confirmation. Revenir sur la commande après l’essai hébergé et vérifier le statut. Les domaines de paiement autorisés sont limités dans l’adaptateur. Confirmer le domaine réel avec le prestataire sur son espace de test avant tout élargissement.

La [documentation](https://docs.geniuspay.ci/) et les [tarifs](https://geniuspay.ci/pricing) ne garantissent pas que le compte de Revant puisse encaisser au Niger ni reverser les fonds à des tiers. Faire confirmer l’éligibilité, les opérateurs, les frais et les reversements pour une place de marché. Aucun pays de substitution.

### Option iMoney

Choisir `ipay`. Définir `IPAY_MONEY_ENABLED=true`, `IPAY_MONEY_ENVIRONMENT=sandbox`, `IPAY_MONEY_SECRET_KEY_SANDBOX` et `IPAY_MONEY_WEBHOOK_SECRET` dans le service de test uniquement. L’application utilise exclusivement le nom fictif Revant Sandbox et les [numéros réservés](https://docs.i-pay.money/guides/sandbox-et-tests). La consultation par référence se fait sur le compte authentifié. Si le montant du prestataire diffère du montant attendu, aucune confirmation ne sera enregistrée. Vérifier notamment le traitement des frais sur le compte de test.

## Recette et limites

- Ouvrir **Portefeuille → Acheteur → commande confirmée**. Un compte hors liste ne voit aucun essai. Un refus confirmé permet une nouvelle tentative. Recharger la page pendant une attente et cliquer sur **Vérifier le statut** sans recréer de paiement.
- Tester la réception d’un rappel en double et sa réception tardive. La référence, la devise si renvoyée, le montant et le statut sont vérifiés par lecture de l’API. Les écritures conditionnelles empêchent un ancien état d’écraser une confirmation. Le statut reste en attente si le résultat est incertain. En cas de référence introuvable après une coupure, rapprocher manuellement la tentative de test avec le prestataire avant de poursuivre. Aucun renvoi automatique de création.
- Contrôler que les tables de production des paiements, soldes et commandes restent inchangées. Supprimer les variables de test ou désactiver `REVANT_PAY_SANDBOX` pour fermer le parcours.
- Lancer `node tests/revant-pay.test.mjs` pour les scénarios simulés. Une recette avec les comptes officiels reste nécessaire. Le mode réel nécessite une intégration distincte, la validation des conditions de règlement des vendeurs, des litiges et des remboursements.
