# Nexus Mini Games

Module Foundry VTT **V14** : mini-jeux interactifs synchronisés (terminaux de science-fiction) pour
ponctuer les scènes RP. Indépendant du système de jeu, aucun autre module requis. Interface en
français.

## Mini-jeux

| Type                                      | Principe                                                                                                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dérivation électrique (`circuit-routing`) | Tourner les pièces (clic, Entrée, Espace) pour alimenter toutes les destinations. Pièces verrouillées fixes, aucune limite de rotations.                                                                         |
| Décryptage de données (`data-breach`)     | Choisir des codes dans la matrice : 1re ligne, puis alternance colonne / ligne. Reproduire l'objectif principal (les secondaires sont facultatifs), puis **Valider**. Annulation libre de la dernière sélection. |
| Synchronisation de signal (`signal-sync`) | Régler fréquence, amplitude et phase jusqu'à la correspondance requise. Le signal brille au seuil : valider.                                                                                                     |

Chaque plateau est généré aléatoirement à chaque partie et à chaque tentative, et vérifié réalisable
à la génération.

## Utilisation (MJ)

1. Bouton flottant **Mini-jeux** (déplaçable, position mémorisée) ou _Paramètres → Mini-jeux_.
2. **Nouveau mini-jeu** : nom, type, terminal, difficulté (préréglage ou personnalisé), chronomètre,
   tentatives, messages de réussite et d'échec, paramètres avancés.
3. **Prévisualiser** (œil) : partie locale, invisible des joueurs.
4. **Lancer** : l'invitation s'ouvre chez tous les joueurs connectés ; le premier inscrit joue, les
   autres regardent en direct. Barre MJ : pause, ±10 s, forcer réussite / échec, annuler, relancer,
   clore. Le résultat est publié une fois dans le chat.

Les fenêtres de session ne se ferment pas pendant une session publique (le MJ les ferme pour tous
avec _Clore la session_). Si le MJ se déconnecte, la fenêtre devient fermable.

## Architecture

- `src/domain/` : règles pures testées (moteurs, générateurs, cycle de session, validation, protocole).
- `src/services/session-service.ts` : autorité (client MJ qui détient la session) et transport socket.
- `src/foundry/` : bibliothèque (réglage de monde), chat, sons.
- `src/ui/` : fenêtres ApplicationV2 construites en DOM, vues SVG des jeux.

## Limites connues

- **Pas d'anti-triche absolu** : l'état de la partie circule entre clients ; un joueur avec les outils
  développeur peut lire les données publiques (dont la courbe cible du signal). La solution du circuit
  et le chemin témoin du décryptage ne sont jamais transmis.
- **Aucune reprise** après rechargement du MJ qui détient la session : les fenêtres des joueurs
  passent en « liaison perdue » et deviennent fermables.
- Plusieurs MJ : le MJ actif de Foundry arbitre ; deux lancements simultanés sont sérialisés par lui.
- La bibliothèque est un réglage de monde, lisible par les joueurs en console (aucun secret dedans).
- Testé uniquement avec le système Nexus (pas de test sur un second système).

## Développement

```bash
npm ci
npm run build && npm run link     # jonction <User Data>/Data/modules/nexus-mini-games -> dist/
npm test                          # moteurs : 500 générations par préréglage
node scripts/make-sounds.mjs      # régénère les deux sons originaux
npm run package                   # archive installable dans build/
```

Preuve avant commit : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`.

## Installation dans Foundry (lien de manifeste)

Dans Foundry VTT : **Add-on Modules › Install Module**, coller dans « Manifest URL » :

```text
https://github.com/HalTorns/nexus-mini-games/releases/latest/download/module.json
```

Publier une version : mettre à jour `version` dans `public/module.json`, puis créer une release GitHub
avec le tag `v<version>`. Le workflow `Release` construit le zip et attache `module.json` et le zip à la release.

## Réglages (Paramètres > Configurer les paramètres > Nexus Mini Games)

| Réglage                                      | Portée      | Défaut                                                               |
| -------------------------------------------- | ----------- | -------------------------------------------------------------------- |
| Langue / Language                            | utilisateur | Automatique (langue de Foundry, anglais si ce n'est pas le français) |
| Afficher le bouton flottant (MJ)             | utilisateur | oui                                                                  |
| Taille du bouton flottant (48, 64, 80 px)    | utilisateur | 64 px                                                                |
| Position du bouton flottant : Réinitialiser  | utilisateur | bouton                                                               |
| Volume des sons (% du volume de l'interface) | utilisateur | 100 %                                                                |
| Ouverture chez les joueurs                   | monde       | Ouverture automatique (ou notification avec un bouton « Ouvrir »)    |
| Résultat dans le chat                        | monde       | Public (ou MJ seulement, ou aucun message)                           |
| Messages de réussite / d'échec par défaut    | monde       | vides : textes du module                                             |

## Traduction

Français et anglais : `t("Texte français")` avec `src/i18n/en-strings.json` (le texte français sert de clé).
Les messages du domaine et du MJ actif sont traduits à l'affichage ; le message de chat est réécrit dans la
langue de chaque lecteur.
