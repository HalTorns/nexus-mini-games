# Relecture 0.1.0

Relecture par Codex (gpt-6.2-sol, effort medium) du diff `main..feature/v0.1`, deux rounds, en lecture
seule. Corrections appliquées par Claude, preuve complète verte après chaque round
(`typecheck`, `lint`, `format:check`, 56 tests, `build`).

## Round 1 (14 remarques)

| # | Gravité | Remarque | Suite |
| --- | --- | --- | --- |
| 1 | Bloquant | Un joueur peut publier un snapshot en se désignant arbitre | **Corrigé** : seuls les MJ peuvent publier un état ou une clôture ; vérifié en recette (snapshot forgé ignoré) |
| 2 | Bloquant | Un lancement/relance par un second MJ désigne ce MJ comme arbitre alors que le MJ actif détient la session | **Corrigé** : `SessionContext.authorityUserId` = client qui arbitre ; test unitaire |
| 3 | Important | Snapshots mal formés acceptés (contrôle de forme minimal) | **Refusé** : après la correction 1, seuls les MJ publient un état ; un MJ Foundry exécute déjà du code arbitraire chez tous, la validation profonde n'ajoute pas de frontière de confiance |
| 4 | Important | `join` / commandes MJ sans identifiant de session : une intention retardée vise la session suivante | **Corrigé** : `sessionId` facultatif, envoyé par l'interface, contrôlé dans la file de l'arbitre ; test unitaire |
| 5 | Important | Déconnexion ignorée si la session a changé de révision entre-temps | **Corrigé** : comparaison sur l'identifiant de session, appliquée à l'état courant |
| 6 | Important | Fenêtre verrouillée après une clôture manquée pendant une coupure réseau sans rechargement | **Refusé (limite connue)** : un rechargement (F5) resynchronise ; la fermeture de secours existe quand l'autorité est perdue |
| 7 | Important | Pause / ±10 s après l'échéance mais avant le tick : tentative figée à zéro ou remise en jeu | **Corrigé** : l'échéance passée l'emporte (échec de tentative, commande refusée) ; test unitaire |
| 8 | Important | Demandes de synchronisation hors limite de débit ; file non bornée avant le contrôle | **Corrigé** : limite de débit à la réception, `sync` compris |
| 9 | Important | Signal Sync : un écho en retard écrase un autre réglage | **Corrigé** : seuls les paramètres modifiés sont envoyés (`wave` partiel) ; test unitaire |
| 10 | Important | Deux MJ qui sauvegardent en même temps : la dernière écriture efface l'autre | **Refusé (limite connue)** : bibliothèque = réglage monde à dernier écrivain gagnant, cas rare (deux MJ éditant au même instant) |
| 11 | Important | Clore ou relancer une partie en cours ne publie pas l'annulation (§3.3) | **Corrigé** : `Transition.ended` publie l'annulation de la session sortante ; test unitaire + recette |
| 12 | Mineur | Data Breach : 3×3, buffer 9, 2 codes refusé alors que jouable | **Corrigé** : repli sur un chemin témoin court ; test unitaire |
| 13 | Mineur | Circuit : cadenas non mis à jour entre deux tentatives de même forme | **Corrigé** : verrous inclus dans la clé de reconstruction |
| 14 | Mineur | Éditeur : modifier la durée ne passe pas en « Personnalisé » | **Corrigé** |

## Round 2 (5 remarques)

| # | Gravité | Remarque | Suite |
| --- | --- | --- | --- |
| 1 | Élevée | Deux MJ : A perd la connexion sans recharger, B relance ; à son retour A détient encore l'ancienne session et peut répondre aux `sync` | **Refusé (limite connue)** : exige deux MJ et une coupure sans rechargement ; un rechargement du MJ A supprime sa session en mémoire. À traiter si le jeu à plusieurs MJ devient un usage réel |
| 2 | Moyenne | Data Breach : certaines combinaisons (3×3, séquence 8) passent la validation mais ne se génèrent jamais | **Refusé pour la 0.1** : la génération échoue proprement avec un message utile (« Impossible de générer une matrice valide… ») à la prévisualisation ou au lancement, sans session ouverte ; une borne exacte du plus long chemin alterné reste à établir |
| 3 | Moyenne | Confirmation en deux clics réutilisée après une relance par un autre MJ | **Refusé** : nécessite deux MJ agissant au même instant ; effet limité à relancer à nouveau la session courante |
| 4 | Moyenne | La publication du chat retient la file : un chat lent retarde les inscriptions | **Corrigé** : publication hors file, toujours dédupliquée par session |
| 5 | Faible | Durée modifiée puis paramètre rétabli : le préréglage est réattribué à tort | **Corrigé** : une seule correspondance (paramètres + durée active) |

Aucune injection HTML relevée : textes personnalisés insérés comme texte, corps du message de chat échappé.
