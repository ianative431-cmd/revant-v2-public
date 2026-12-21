# Traiter une demande de suppression Revant

La demande ouvre une procédure manuelle. L’équipe doit organiser le traitement effectif et la confirmation au client. Avant le dépôt, désigner le responsable, prévoir une permanence sur ianative431@gmail.com et valider les durées légales de conservation par pays.

1. Consulter chaque jour la boîte de contact et la file Super Admin `/admin/demandes-suppression`. L’utilisateur peut initier la demande dans Mon compte, suivre son état et l’annuler tant qu’elle est en attente. Hors application, le lien public `/suppression-compte` permet de se connecter ou de contacter l’équipe en cas de perte d’accès.
2. Vérifier la référence et le titulaire par un canal déjà associé au compte. Ne demander aucun mot de passe ni code de connexion. Pour une demande hors application, contrôler l’identité avant toute action. En présence de responsabilités administratives, organiser le transfert avec une personne habilitée.
3. Vérifier que la demande est toujours en attente avant de la prendre en charge. Arrêter le traitement si elle a été annulée. Enregistrer la prise en charge dès vérification de l’identité. Le délai est de 14 jours à partir de cette vérification. Confirmer l’échéance au titulaire et expliquer les exceptions. Pour les demandes reçues par e-mail, suivre la même échéance dans le registre interne. L’état « Traitement en cours » ferme l’annulation en libre-service.
4. Faire contrôler par le responsable habilité les commandes, livraisons, soldes, versements et litiges. Inventorier les dépendances et séparer les obligations légales des données effaçables. Définir la date de purge et limiter l’accès aux seules pièces à conserver. Ne jamais supprimer en cascade un historique comptable.
5. Dans le processus d’exploitation validé, révoquer les accès, retirer les annonces, supprimer les fichiers de stockage et leurs copies, les coordonnées, préférences, jetons, profils et contenus liés. Traiter aussi messages, avis, tickets, comptes tiers et données détenues par les prestataires. Anonymiser irréversiblement ce qui doit subsister sans identification. Prévoir la purge des sauvegardes selon leur échéance. Résoudre les dépendances avant la suppression définitive du compte Auth, qui retire la demande de la file.
6. Vérifier que la reconnexion, les anciens liens médias et les alertes ne fonctionnent plus, que les données publiques sont retirées et que les écritures obligatoires restent cohérentes. Confirmer au titulaire le traitement et les exceptions par son canal vérifié. Conserver seulement la preuve minimale justifiée. Si une étape échoue, garder le dossier ouvert et en informer le demandeur.

## Validation technique isolée

Utiliser d’abord des données fictives. Sur une copie de test, appliquer les migrations `20261114133000_add_user_blocks` et `20261221120000_marketplace_privacy_requests`. Le fichier historique `pending_migrations/20261114150000_account_deletion_requests.sql` reste hors déploiement. Ne pas activer les anciennes procédures.

Depuis la racine du dépôt, tester la file et les blocages avec une base en mémoire sans données réelles.

```sh
sandbox=$(mktemp -d)
npm install --prefix "$sandbox" --ignore-scripts @electric-sql/pglite@0.6.3
cp store/privacy-fixture.mjs "$sandbox/"
node "$sandbox/privacy-fixture.mjs"
```

La simulation couvre enregistrement, doublon, annulation, prise en charge, blocage et déblocage. L’effacement effectif et la confirmation nécessitent une répétition distincte sur un compte jetable avec fichiers et commande fictive.
