# Recette 0.1.0

- **Date** : 9 décembre 2026
- **Foundry** : V14 build 14.371, serveur headless `node main.js` sur le port 30001 (Node 24.16)
- **Système** : Nexus (monde de recette uniquement ; le module n'en dépend pas)
- **Monde** : `mini-games-test` (« Mini Games - Test ») : Gamemaster (MJ), Joueur1, Joueur2, sans mot de passe
- **Module** : build de production (`npm run build`), lié par `npm run link`
- **Clients** : 3 navigateurs Chromium (Playwright), un par utilisateur, `deviceScaleFactor` 1

## Rejouer la recette

```bash
npm run build && npm run link
# serveur de test lancé sur http://localhost:30001 (voir tools/p0/fvtt.mjs)
node tools/setup-world.mjs   # crée puis lance le monde (une seule fois)
node tools/setup-users.mjs   # Joueur1, Joueur2, module activé (une seule fois)
node tools/recette.mjs       # remet l'état du module à zéro puis déroule la recette
```

## Résultats

**32/32 vérifications OK** au dernier passage (après les corrections de relecture).

| Domaine | Vérifications |
| --- | --- |
| Bibliothèque | 4 configurations enregistrées ; écriture refusée à un joueur |
| Bouton flottant | Présent chez le MJ (logo Codex), absent chez les joueurs |
| Prévisualisation | Ouverte chez le MJ, invisible chez les joueurs |
| Invitation | Ouverte chez les 3 clients (illustration du type) ; second lancement refusé ; un seul participant après inscriptions simultanées ; démarrage immédiat |
| Circuit Routing | Rotation répliquée à l'identique (MJ, participant, spectateur) |
| Sécurité | Action d'un spectateur refusée ; commande MJ forgée par un joueur refusée ; snapshot forgé par un joueur (faux arbitre, faux résultat) ignoré par le MJ et les autres joueurs |
| Fenêtre | Non fermable côté joueur (Échap / close) pendant la session |
| Commandes MJ | Pause : actions refusées ; forcer la réussite : résultat identique chez tous, un seul message de chat ; clôture : fenêtres fermées chez tous |
| Clôture d'une partie en cours | Un message « annulé » publié (§3.3) |
| Data Breach | Sélection en première ligne répliquée ; undo répliqué ; validation sans le principal → échec final |
| Signal Sync | Valeur finale du slider répliquée après balayage rapide ; réussite automatique au seuil |
| Chronomètre | Tentative suivante après expiration, même participant ; +10 s partagé ; retrait jusqu'à zéro → échec final |
| Relance | Nouvelle invitation, aucun participant réservé |
| Connexions | Déconnexion du participant → annulation ; joueur arrivé pendant l'invitation : fenêtre ouverte |

### Historique des passages

1. Avant corrections : 27/30. Les 3 KO (clôture, chrono ×2) venaient de délais fixes du script, pas
   du module (vérifié par un passage ciblé : expiration et clôture correctes). Délais fixes remplacés
   par des attentes bornées (`until`).
2. Après relecture : 30/30, puis 32/32 avec les deux vérifications ajoutées (snapshot forgé,
   annulation à la clôture). Un passage intermédiaire s'est arrêté une fois sur un clic Data Breach
   (cases désactivées) ; non reproduit au passage suivant ni au passage final.

## Captures (`docs/img/`)

| Capture | Contenu |
| --- | --- |
| `recette-01-bibliotheque.png` | Bibliothèque du MJ, bouton flottant « Mini-jeux » |
| `recette-02-preview-circuit.png` | Prévisualisation MJ |
| `recette-03-invitation-joueur.png` | Invitation côté joueur, avec illustration |
| `recette-04-circuit-spectateur.png` | Circuit Routing vu par un spectateur |
| `recette-05-circuit-mj.png` | Circuit Routing vu par le MJ, barre de commandes |
| `recette-06-resultat-joueur.png` | Résultat (décision du MJ) et message de chat |
| `recette-07-breach-spectateur.png` | Data Breach vu par un spectateur |
| `recette-08-signal-spectateur.png` | Signal Sync vu par un spectateur |
| `recette-09-signal-reussite.png` | Signal Sync réussi côté participant |

Défaut visuel corrigé pendant la recette : colonnes de la bibliothèque décalées par rapport à
l'en-tête et boutons d'action coupés à droite (largeur d'actions fixe, fenêtre portée à 900 px).

## Non testé

- Deux MJ connectés simultanément (lancement par un second MJ, reprise après perte d'autorité) :
  couvert par les tests unitaires seulement.
- Coupure réseau sans rechargement, chat lent (> 8 s).
- Rendu sur un vrai GPU / l'application de bureau (recette en SwiftShader headless).
- Sons de réussite/échec (non audibles en headless).
