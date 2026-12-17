# Revant · Contrôle visuel du parcours d’achat

## Retour à la navigation et aux cartes produit d’origine

La référence est la version publique qui précédait la refonte. Le reste du parcours d’achat reste en place. Les captures de cette révision figurent dans `Revant-Navigation.pdf`, avec un catalogue et un compte de démonstration.

- Sur le web, la barre propose Accueil, Message, Panier et Paramètres. Le portefeuille s’ajoute après connexion. Le menu de l’accueil conserve les accès aux catégories et aux favoris.
- Les cartes carrées affichent catégorie, avis, nom et prix sur la photo. À 390 px, les deux colonnes mesurent environ 170 px chacune. La fiche affiche les commandes de quantité sous le prix, y compris lorsque le stock limite l’achat à un seul exemplaire.
- Le réglage Liquid Glass change le flou de la barre web, des étiquettes de catégorie et des miniatures. Le navigateur peut imposer un fond opaque pour le contraste ou la réduction de transparence.

Sur la compilation de production locale, Chromium a vérifié les formats de 320 à 1 366 px. Les cinq destinations tiennent sur les écrans de 320 à 414 px avec le texte normal et agrandi. Contrôles effectués en mode clair et sombre, avec et sans connexion, sur la sélection de taille, les limites de stock, les favoris, le panier et les filtres. La syntaxe Swift a été contrôlée sous Linux. Le rendu natif de la barre iOS reste à vérifier sur appareil ou simulateur Apple.

## Historique de la refonte initiale (nº 350)

### Périmètre

Comparaison des cinq pièces jointes de la conversation avec les écrans de la marketplace Next.js. Les images de référence restent dans la conversation. Les captures de contrôle sont regroupées dans `Revant-Refonte-captures.zip` et une sélection figure dans `Revant-Refonte.pdf`. Les vêtements, les commandes et les utilisateurs des captures sont fictifs. Les fiches visibles dans l’application proviennent du catalogue habituel.

Tests sur la compilation de production locale, dans Chromium 156 sous Linux avec Playwright 1.66, à un pixel par pixel CSS. Contrôle des fenêtres de 320 × 740, 320 × 720, 390 × 844, 420 × 916 et 1 366 × 900. L’inventaire de référence exclut les cadres de téléphone, les barres système, le texte de conversation et les signatures des maquettes.

### Comparaison avec les références

| Pièce jointe | Éléments observés | Rendu vérifié |
| --- | --- | --- |
| 1 · Panier, 599 × 1 280 | Dans l’écran intégré, quatre lignes blanches compactes et suppression latérale sur fond rose. | `panier.png`, `panier-glisse.png`, `commande.png`. Vignettes, choix de taille, prix, boutons de quantité, sous-total fixe et commande séparée par boutique. |
| 2 · Détail, 920 × 1 280 | Titre centré, champs sur deux colonnes, séparateurs pointillés, QR, deux actions. | `recu.png`, `recu-export.png`. Reçu de livraison privé, retour aux commandes et téléchargement. Le bouton de partage transmet un résumé sans QR. |
| 3 · Mode, 1 280 × 1 280 | Deux états à comparer. Le bandeau mesure environ 382 × 212 dans la référence. Les photos occupent deux colonnes. | `accueil.png`, `accueil-complet.png`, `catalogue.png`, `recherche.png`. À 390 px, bannière de 354 × 197, marges de 18 px, deux photos de 169 × 211 séparées par 16 px. La bannière disparaît pendant la recherche pour libérer de la place. |
| 4 · Icônes, 647 × 1 536 | Traits arrondis et pictogrammes monochromes. | Icônes Lucide avec trait voisin de 1,8. Contrôle des cœurs sur fond blanc, boutons de filtre et pictogrammes de navigation en clair et sombre. |
| 5 · Navigation, 960 × 917 | Barre noire avec cinq destinations et un seul libellé actif. | `accueil.png`, `petit-categories.png`, `panier.png`, `favoris.png` et `theme.png`. Hauteur de 66 px à 390 px de large. |

Le vert citron unifie les boutons d’achat et de vente. Le violet et l’orange restent disponibles. La photographie de bannière originale remplace le visuel publicitaire et le bouton « Vendre » remplace le pourcentage de remise. Le détail affiche le statut de livraison. Le QR n’accorde aucun droit de lecture et le reçu ne certifie aucun paiement.

### Écarts corrigés

| Priorité | Observation initiale | Vérification après correction |
| --- | --- | --- |
| P1 | Une animation d’entrée plaçait le sous-total devant la quatrième ligne du panier et pouvait masquer le formulaire au changement de page. | Les ancêtres ne sont plus transformés. Le bas de la barre coïncide avec le bord de l’écran avant et après défilement. Le formulaire complet apparaît dans `commande.png`. |
| P1 | Le thème sombre rendait l’icône du visiteur invisible et imposait un dégradé violet aux catégories. | Les anciennes règles sont isolées. L’avatar, le champ de recherche et la pastille active sont lisibles dans `sombre-vert.png` et `sombre.png`. |
| P2 | Sur ordinateur, la photo de couverture ne remplissait pas la largeur du contenu. | `ordinateur.png` montre une bannière pleine largeur alignée sur la grille de quatre colonnes. |
| P2 | Les noms des couleurs étaient coupés à 320 px. | Les trois options sont empilées dans `theme.png`. Le champ de recherche reste lisible dans `petit-violet.png`. |
| P2 | Au bas de la page, le menu pouvait masquer les liens légaux. | Une marge tient compte de la navigation et du sous-total. Contrôle de la position du dernier élément après défilement complet. |

### Vérifications fonctionnelles

- Compilation Next.js et TypeScript, ESLint, 26 fichiers de tests Node. Aucun débordement horizontal de page observé sur les captures. Aucune erreur JavaScript pendant le parcours principal.
- Filtres de prix, refus d’un intervalle inversé, stock et tri. Sur 27 résultats, la deuxième requête conserve les paramètres après les 24 premiers articles.
- Ajout et retrait d’un favori, navigation entre les cinq onglets, changements de couleur, mode sombre système, visiteur et compte de démonstration.
- Quantité conservée au rechargement, stock maximal, retrait latéral et annulation, deux boutiques séparées, ouverture du récapitulatif sans envoi de commande.
- Lecture des QR à l’écran et dans le PNG avec jsQR. Les deux ouvrent la même adresse locale privée. Un visiteur est envoyé à la connexion. Les tests excluent une commande d’un autre acheteur et une commande non livrée. La copie du résumé ne comporte aucun lien.

### Limites

Les résultats concernent le rendu web local avec services simulés. Ils ne valident ni un achat réel ni la livraison de notifications. Les sources Swift passent le contrôle syntaxique. La compilation Xcode, le rendu iOS et le partage natif restent à vérifier sur environnement Apple. Aucun déploiement.

final result: passed
