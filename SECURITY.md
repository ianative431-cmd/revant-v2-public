# Règles de sécurité — Revant

Ce document s'applique à tout code écrit dans ce projet, à toutes les étapes futures. Il reprend et complète l'audit de sécurité réalisé en amont (`revant_audit_securite.md`, `revant_etat_reel_et_plan.md` — Partie 5).

## Principe général
Toute validation faite côté frontend doit être dupliquée côté serveur. Le frontend n'est jamais considéré comme une protection suffisante, quelle que soit la simplicité apparente du champ concerné.

## Règles obligatoires

1. **Injections SQL/NoSQL** — Toujours passer par le client Supabase (requêtes paramétrées). Jamais de SQL dynamique construit à partir d'une entrée utilisateur, y compris dans une future fonction RPC.
2. **XSS** — Échapper tout contenu généré par un utilisateur avant affichage. Ne jamais injecter de HTML brut non filtré provenant d'un utilisateur.
3. **CSRF** — Cookies de session `SameSite=Lax` ou `Strict` (géré par `@supabase/ssr`). Exiger une revalidation explicite pour les actions sensibles, notamment le retrait et la suppression de compte.
4. **Authentification et sessions** — Supabase Auth émet les sessions. Les deux parcours administratifs ajoutent les vérifications décrites ci-dessous. Ne pas créer de système parallèle de sessions ni de nouvel algorithme de hachage.
5. **Rôles et permissions** — Toute vérification de rôle (acheteur/vendeur/admin) se fait côté serveur, via RLS Supabase ou un helper serveur (`src/server/auth/`). Jamais via une donnée transmise par le client ou déduite d'une URL. Un test d'accès direct à une ressource ou route non autorisée doit systématiquement échouer.
6. **Rate limiting et force brute** — Limiter les tentatives côté serveur sur toute route de connexion, réinitialisation, création de compte ou d'annonce, et sur les futures routes financières.
7. **Fichiers uploadés** — Vérification du type réel (pas seulement l'extension), taille limitée, nom de fichier généré aléatoirement, jamais le nom d'origine. Les documents KYC doivent rester dans un espace privé séparé, accessible uniquement par URL signée temporaire.
8. **Secrets** — Jamais en dur dans le code, jamais commités. Toute variable nouvelle est déclarée dans `.env.example` sans valeur, et documentée dans `src/lib/env.ts`. La clé service role Supabase ne doit jamais porter le préfixe `NEXT_PUBLIC_` et ne doit jamais être importée dans un fichier accessible au navigateur (`admin.ts` utilise `import "server-only"` pour le garantir au build).
9. **En-têtes HTTP de sécurité** — Définir HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` et `Referrer-Policy` dans `next.config.ts`. Le proxy génère la CSP avec un nonce différent à chaque réponse HTML et `frame-ancestors 'none'`. Aucune page Revant ne doit être intégrée dans un cadre, même sur sa propre origine. La directive `frame-src` contrôle séparément les cadres que Revant peut charger.
10. **CORS** — Restreindre aux domaines officiels de Revant pour les routes publiques qui ont besoin de requêtes interorigines.
11. **Cookies** — Protéger les cookies réservés au serveur avec `HttpOnly`, `Secure` en production et un attribut `SameSite` adapté. Vérifier séparément les cookies du SDK qui nécessitent un accès depuis le navigateur.
12. **Erreurs serveur** — Ne jamais renvoyer au client une stack trace, une requête SQL, un mot de passe ou un token. Messages génériques côté client, détails uniquement dans les logs serveur.
13. **Routes admin** — Vérification de rôle côté serveur à chaque requête, jamais par simple masquage dans l'interface.
14. **Paiements** — Idempotence stricte, vérification systématique de la signature des webhooks, validation serveur des montants et des statuts, aucune donnée de carte stockée par Revant.
15. **Dépendances** — La validation GitHub exécute `npm audit --include=dev --audit-level=moderate`. Une alerte de niveau modéré ou supérieur fait échouer le contrôle. Les alertes de faible gravité restent visibles.
16. **Logs** — Jamais de mot de passe, token, numéro de carte ou document KYC dans un log, quel qu'il soit.

## Gestion des accès administratifs

- **Administrateur manuel** — Seul le Super Admin autorisé crée, renouvelle ou révoque un accès dans Équipe et permissions. La clé est obligatoire et saisie sur une seule ligne, sans contrainte de longueur ou de composition. Privilégier une clé longue, unique et aléatoire. La copie et le collage nécessitent une action explicite de l’utilisateur. La clé est traitée côté serveur avec `scrypt` et un sel aléatoire. Conserver uniquement le sel et le résultat de la dérivation. Après vérification, le serveur obtient une session Supabase sans envoi de courriel et lie son identifiant à une autorisation de 12 heures. Le renouvellement et la révocation invalident les autorisations administratives en cours. La révocation retire aussi le rôle et les exceptions individuelles.
- **Super Admin** — Le compte Google déjà lié sert à la première activation. Pour les connexions suivantes, le serveur dérive le secret Supabase à partir du nom, du prénom, de la clé et du sel avec `scrypt`. Une preuve supplémentaire de 12 heures est liée au compte, à la version des identifiants et à la session. Elle reste dans un cookie réservé au serveur. Le parcours Administrateur ne délivre jamais cette preuve.
- **En cas de perte ou de divulgation** — Révoquer immédiatement l’accès Administrateur concerné, consulter le journal et remettre une clé neuve par un canal confidentiel après vérification de l’identité. Distinguer la fin de l’autorisation administrative de la fermeture d’une session Supabase. Pour le Super Admin, faire intervenir le responsable habilité du projet. Ne jamais demander de clé en clair dans un ticket, une capture ou un journal.
- **Périmètre** — Les règles de durée ci-dessus concernent les deux parcours nom, prénom et clé. Conserver les contrôles distincts des collaborateurs et du rôle Admin Marketing. Les fonctions de gestion manuelle et de liaison de session sont réservées au serveur. Toute évolution doit conserver les contrôles de rôle et les restrictions de retrait.

## Vérification avant publication

Dans un environnement de test, installer les dépendances verrouillées avec `npm ci`, exécuter l’audit, `npm run lint`, `npm test`, puis `npm run build` et `node scripts/check-security-headers.mjs`. Ce dernier contrôle démarre trois serveurs locaux à tour de rôle et lit deux réponses par espace. Il vérifie notamment la protection contre l’encadrement et la correspondance entre le nonce des scripts et celui de la CSP.

Après publication, vérifier également les réponses reçues par le navigateur sur le site public et les deux pages de connexion. Un test du serveur local ne garantit pas la conservation des en-têtes par les intermédiaires HTTP. Les tests sans session ne couvrent pas les opérations authentifiées.

## Première association du second facteur administratif

La version préparatoire nº 392 permet de configurer le facteur avant toute migration. La version avec arrêt d’urgence nécessite en plus les prérequis décrits ci-dessous. Après une connexion récente au domaine privé, ouvrir `/verification-admin` ou choisir **Sécurité → Configurer mon application** dans le Super Admin. Scanner le QR code directement sur son propre appareil. Saisir le code à six chiffres sur le site privé. Ne jamais envoyer de capture, de QR code, de clé ou de code temporaire dans un ticket.

La première validation rend la vérification obligatoire pour les connexions administratives suivantes du compte concerné. Elle ne remplace ni la clé administrative, ni les rôles, ni les contrôles de session existants. Conserver une sauvegarde indépendante protégée de l’application d’authentification. En cas de perte, recourir au responsable Supabase habilité après vérification de l’identité. Le site ne permet ni le remplacement ni la suppression d’un facteur confirmé.

## Arrêt d’urgence et second facteur

Consulter [la procédure de mise en service et de reprise](docs/emergency.md) avant tout déploiement. Cette version nécessite la migration isolée, le contrôle PostgREST, TOTP et deux identités de secours opérationnelles. Une configuration incomplète entraîne une indisponibilité volontaire des routes métier.

Les contrôles de clé et de rôle existants précèdent la vérification TOTP Supabase. Le garde commun des espaces privés exige AAL2 et une activité administrative récente. Après quinze minutes sans requête administrative autorisée, un nouveau code est nécessaire. L’arrêt exige une preuve TOTP de moins de cinq minutes. Aucun écran web ne permet de rouvrir le service.

Le [registre des 48 contrôles](docs/controles.csv) distingue les essais locaux des vérifications sur une installation réelle.
