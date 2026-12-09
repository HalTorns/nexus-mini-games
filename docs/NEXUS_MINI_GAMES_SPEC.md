# Nexus Mini Games — Cahier des charges de développement

**Version de la spécification :** 1.0  
**Cible :** Foundry VTT V14 uniquement  
**Identifiant proposé :** `nexus-mini-games`  
**Statut :** cadrage fonctionnel validé ; architecture à prototyper  
**Langue initiale :** français ; internationalisation prévue  
**Technologies proposées :** TypeScript strict, Vite, ApplicationV2, Handlebars, SVG/CSS, Vitest.

## 0. Instructions pour le développeur / agent de développement

Ce document constitue la référence fonctionnelle du module. Implémenter les fonctionnalités par étapes, avec des tests à chaque étape. Ne pas ajouter de mécaniques non demandées. Vérifier les signatures de l'API publique de Foundry V14 dans la version réellement installée avant d'écrire l'intégration. Ne pas utiliser les API privées ou internes, ni modifier les prototypes du moteur Foundry.

Les sections identifiées **Décision validée** correspondent aux arbitrages du concepteur. Les mentions **Proposition technique** et **À valider** sont des choix d'implémentation ou d'équilibrage, pas de nouvelles exigences imposées par le concepteur. Documenter les écarts et les limites dans le README. Ne pas annoncer une compatibilité ou une sécurité qui n'a pas été vérifiée.

Livrer un module installable dans un monde Foundry vierge, sans Nexus Core, sans Nexus Ship Command et sans autre module obligatoire. Les bibliothèques de build et de test ne constituent pas des dépendances Foundry.

## 1. Vision et périmètre

Nexus Mini Games est une bibliothèque autonome de défis interactifs, destinés à ponctuer les actions RP d'un JDR futuriste : braquage, piratage fictif, ingénierie, communications, exploration du Voile. Les joueurs voient et manipulent des terminaux de science-fiction. Le MJ choisit les conséquences narratives du résultat.

### 1.1 Décisions validées

| Sujet | Règle |
|---|---|
| Système de jeu | Indépendant de tout système de JDR |
| Foundry | V14 uniquement |
| Dépendances | Aucun autre module nécessaire ; aucune intégration requise |
| Accès | Menu « Mini-jeux » du MJ |
| Bibliothèque | Liste simple, persistante dans le monde |
| Création | Nom, type, difficulté et configuration avancée |
| Personnalisation | Nom du terminal, messages de réussite et d'échec |
| Duplication | Oui |
| Prévisualisation | Privée, réservée au MJ |
| Génération | Aléatoire à chaque partie et à chaque nouvelle tentative |
| Sessions | Une seule session publique active dans le monde |
| Joueur | Un seul participant, premier inscrit accepté |
| Démarrage | Immédiat après inscription, sans compte à rebours |
| Spectateurs | Tous les autres joueurs connectés ; le MJ observe également |
| Fenêtres | Ouverture automatique, redimensionnables, non fermables pendant la session publique |
| Diffusion | Même interface, même état et mêmes interactions en direct pour tous |
| Chronomètre | Facultatif, durée configurable |
| Tentatives | Nombre configurable ; nouveau défi et temps réinitialisé à chaque nouvelle tentative |
| Déconnexion du participant | Annulation de la session |
| Relance manuelle MJ | Nouvelle invitation publique, nouveau défi |
| Résultats | Écran final et message dans le chat |
| Clôture | Uniquement à l'initiative du MJ ; fermeture pour tous |
| Historique | Aucun historique dédié |
| Sons | Réussite et échec uniquement |
| Direction artistique | Nexus sombre et turquoise |
| Conséquences | Aucune modification automatique des personnages, ressources, scènes ou systèmes |

### 1.2 Catalogue V1

| ID technique | Nom | Mécanique | Exemples narratifs |
|---|---|---|---|
| `circuit-routing` | Circuit Routing / Dérivation électrique | Rotation de composants et propagation d'énergie | Réacteur, moteurs, alimentation d'un terminal, réparation |
| `data-breach` | Data Breach / Décryptage de données | Matrice de codes, sélection alternée ligne/colonne | Braquage, archives corporatistes, données du Voile |
| `signal-sync` | Signal Sync / Synchronisation de signal | Superposition de deux ondes via trois paramètres | Communications, boucliers, lecteur du Voile |

L'habillage RP n'a aucun effet sur le moteur de jeu. Aucun lien à une pièce, un équipement, un Actor ou un Token. Le joueur s'inscrit en tant qu'utilisateur Foundry. La répétition de séquence (Pattern Recall) est explicitement exclue de la V1.

### 1.3 Hors périmètre

- Intégration avec Nexus Ship Command, Nexus Core, attributs, talents ou jets de dés.
- Gestion d'inventaire, de combat, de scène, de vision ou de déplacement.
- Plusieurs participants actifs, coopération mécanique, plusieurs sessions publiques simultanées.
- Diffusion vidéo ou partage d'écran ; on synchronise des données et des interactions.
- Dossiers, catégories obligatoires, tags, classement, scores persistants, statistiques historiques.
- Signal cible mobile, durée de maintien de la synchronisation, limite de rotations du circuit, jeu de mémoire.
- Intégration à des services externes, serveur dédié au module, audio d'ambiance et sons de clic.

## 2. Parcours utilisateur

### 2.1 Bibliothèque du MJ

Le MJ ouvre le menu « Mini-jeux » depuis une entrée Foundry dédiée. Proposition : bouton dans les contrôles de scène et entrée de secours dans les paramètres du module. Le menu ne dépend pas de la scène active. Il contient une liste simple des configurations, avec nom, type, difficulté, durée ou mention « Sans limite », nombre de tentatives et actions.

Actions : créer, modifier, dupliquer, supprimer (confirmation), prévisualiser et lancer. Un bouton « Session en cours » permet au MJ de retrouver la session publique, si elle existe. Les joueurs n'ont pas accès aux fonctions d'administration. Les opérations d'édition ne modifient jamais le snapshot d'une session déjà créée.

### 2.2 Éditeur d'une configuration

Champs :

| Champ | Type | Règle |
|---|---|---|
| Nom | Texte | Obligatoire ; nom affiché dans la bibliothèque et l'invitation |
| Type | Sélection | Un des trois moteurs |
| Nom du terminal | Texte | Facultatif ; valeur de repli selon le type |
| Difficulté | Sélection | Facile, normal, difficile, extrême, personnalisé |
| Chronomètre | Booléen | Activé ou désactivé |
| Durée | Entier (secondes) | Visible si chronomètre actif |
| Tentatives | Entier positif | Nombre total, première tentative comprise |
| Message de réussite | Texte | Facultatif, valeur de repli localisée |
| Message d'échec | Texte | Facultatif, valeur de repli localisée |
| Paramètres avancés | Selon le type | Voir sections 6 à 8 |

**Proposition :** une tentative par défaut, durée issue du préréglage ; plages initiales de 5 à 600 secondes et 1 à 10 tentatives. Une modification manuelle des paramètres d'un préréglage indique « Personnalisé ». Prévoir une action pour restaurer le préréglage. Lors d'un changement de type, réinitialiser les paramètres spécifiques, conserver les champs communs et demander confirmation si nécessaire. Valider les paramètres avant sauvegarde, preview et lancement.

Dupliquer crée un nouvel identifiant et une copie profonde, avec un nom proposé « [Nom] (copie) ». La génération d'un plateau n'est pas persistée dans une configuration.

### 2.3 Prévisualisation

Le MJ joue localement avec les mêmes moteurs, paramètres et UI que la session publique. Aucun socket de diffusion, aucune invitation, aucun chat, aucun son chez les autres utilisateurs. La preview peut être fermée librement. Elle ne réserve pas la session publique et ne modifie pas la bibliothèque. Proposition : empêcher la preview locale pendant une partie publique pour éviter la confusion du MJ.

### 2.4 Lancer un défi

1. Le MJ clique sur Lancer ; le module valide la configuration et prépare le premier défi aléatoire avant d'ouvrir l'invitation.
2. Une invitation automatique apparaît chez tous les joueurs connectés, indépendamment de la scène. Elle affiche nom, terminal, type, difficulté, durée et nombre de tentatives.
3. Le premier joueur dont la demande d'inscription est acceptée par l'autorité devient le participant. Une seule demande peut gagner. Les joueurs perdants deviennent spectateurs.
4. Le jeu démarre immédiatement, sans validation supplémentaire du MJ, sans bouton Prêt et sans compte à rebours. La fenêtre s'ouvre ou se transforme en interface de jeu pour tous, y compris le MJ.
5. Le participant manipule le terminal. Chaque interaction acceptée est répliquée aux autres clients en lecture seule.
6. Le moteur détermine la réussite ou l'échec, ou le MJ intervient. Le résultat et les éventuels objectifs secondaires sont affichés, puis un message final est publié dans le chat.
7. L'écran reste ouvert jusqu'à « Clore la session » par le MJ. Aucun autre lancement public n'est possible avant clôture, sauf via la commande spéciale Relancer.

### 2.5 Interface publique

Entête commune : nom de terminal, nom du défi, nom du participant, tentative X/Y, statut, chronomètre si activé. Zone centrale : interface du moteur. Bandeau discret « Vous participez » ou « Spectateur » ; ne change pas la représentation du plateau. Les spectateurs peuvent parler avec le participant via leurs moyens habituels, mais aucun contrôle du jeu ne leur est accessible.

Fenêtres redimensionnables et responsives. Ne pas imposer le plein écran. Empêcher la fermeture ordinaire (croix, raccourci de fermeture) tant que la session publique n'est pas close, sauf mécanisme de récupération en cas de panne. Il est impossible d'empêcher techniquement la fermeture d'un onglet du navigateur ; traiter ceci comme une déconnexion, pas comme une garantie de visibilité forcée.

Le MJ voit le même plateau sans solution ni informations de résolution cachées, avec une barre de contrôle supplémentaire. Aucun contrôle de jeu réservé au MJ autre que les commandes de session. Le preview est l'exception locale.

## 3. Cycle de vie et règles de session

### 3.1 Machine à états

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> inviting: lancement MJ
    inviting --> running: premier inscrit accepté
    inviting --> cancelled: annulation MJ
    running --> paused: pause MJ
    paused --> running: reprise MJ
    running --> retrying: échec de tentative avec essais restants
    retrying --> running: nouveau défi généré
    retrying --> cancelled: annulation ou déconnexion
    running --> success: réussite naturelle ou forcée
    paused --> success: réussite forcée
    running --> failed: échec final ou forcé
    paused --> failed: échec forcé ou temps épuisé
    running --> cancelled: annulation ou déconnexion
    paused --> cancelled: annulation ou déconnexion
    success --> idle: clôture MJ
    failed --> idle: clôture MJ
    cancelled --> idle: clôture MJ
    success --> inviting: relance MJ
    failed --> inviting: relance MJ
    cancelled --> inviting: relance MJ
```

La relance manuelle est également autorisée depuis `inviting`, `running`, `paused` et `retrying`, selon confirmation du MJ ; elle remplace atomiquement l'ancienne session par une nouvelle invitation. L'ancienne session ne peut plus recevoir d'action. L'état `retrying` est transitoire et non interactif. Les états de résultat sont terminaux pour leur session.

### 3.2 Tentatives et chronomètre

**Décisions validées :** nouveau défi aléatoire à chaque tentative ; temps réinitialisé ; nombre total de tentatives configurable.

**Proposition d'implémentation :** après un échec naturel, si une tentative reste, afficher un court bandeau « Tentative suivante » puis générer un nouveau plateau avec le même participant. Le compteur commence lorsque le plateau est prêt, sans compte à rebours. L'échec d'une tentative intermédiaire ne publie pas de résultat final dans le chat et ne clôture pas la session. Si aucune tentative ne reste, résultat `failed`. Pour les jeux sans chronomètre, le module ne crée pas d'échec arbitraire ; seules les conditions du moteur (par exemple validation explicite de Data Breach) ou une commande du MJ peuvent terminer la tentative/session.

Une réussite arrête immédiatement la tentative et la session. Forcer l'échec ou la réussite par le MJ produit directement un résultat final, indépendamment des tentatives restantes. Annuler ne consomme pas une nouvelle tentative. Relancer crée une nouvelle session, réinitialise tous les essais et le chronomètre, et libère la place pour un nouveau participant.

### 3.3 Commandes du MJ

| Commande | Effet |
|---|---|
| Pause | Fige le chronomètre et refuse les entrées de jeu |
| Reprendre | Relance depuis le temps restant, sans nouveau défi |
| Ajouter du temps | Ajoute une durée au temps restant de la tentative actuelle |
| Retirer du temps | Retire une durée, minimum zéro ; si zéro, applique l'échec de tentative |
| Forcer réussite | Résultat final réussi, marqué comme décision MJ dans l'état technique |
| Forcer échec | Résultat final échoué, pas de nouvelle tentative automatique |
| Relancer | Nouvelle session et nouvelle invitation à tous ; ancien état invalidé |
| Annuler | Résultat annulé, distinct d'un échec |
| Clore la session | Ferme les fenêtres de tous les clients et libère le verrou mondial |

**Propositions :** boutons ±10 s (valeur modifiable plus tard), désactivés sans chronomètre ; actions destructrices confirmées. La clôture d'une partie non terminée équivaut à annuler puis fermer ; depuis un résultat, elle ferme sans réécrire le résultat. Relancer une partie encore ouverte annule l'ancienne et invite à nouveau. Une déconnexion du participant pendant une partie active entraîne une annulation et laisse l'écran de résultat ouvert jusqu'au MJ. Une déconnexion après le résultat ne change rien.

### 3.4 Résultat et chat

Écran final : nom du mini-jeu, terminal, participant, statut (réussite/échec/annulation), message narratif configuré, tentatives consommées et objectifs secondaires éventuels. Les valeurs sont identiques pour les spectateurs, le participant et le MJ. Le MJ seul dispose des commandes de clôture et de relance. Proposition : message neutre localisé pour une annulation, sans son de réussite/échec.

Créer un seul `ChatMessage` public par session terminale, via l'autorité. Ne pas créer de message par action ou tentative. Dédupliquer les retransmissions avec l'identifiant de session. Aucun tableau de scores, aucun journal dédié. Les messages du chat restent soumis à la persistance native de Foundry ; « aucun historique » ne signifie pas effacer automatiquement le chat.

## 4. Données et architecture

### 4.1 Séparation fondamentale

- **Configuration** : persistante, modifiable uniquement par le MJ dans l'interface d'administration.
- **Session** : état partagé éphémère, configuration figée, un participant, un compteur d'essais, un état de jeu, éventuellement un délai.
- **Moteur** : logique pure, sans dépendance Foundry, sans DOM ni socket ; reçoit une action, produit un nouvel état.
- **Présentation** : affiche l'état et émet des intentions d'interaction ; ne décide pas seule du résultat.
- **Transport** : échange les intentions et les snapshots, gère identité, ordre, reconnexions et erreurs.

### 4.2 Modèles TypeScript proposés

Les interfaces ci-dessous sont des contrats internes proposés, pas des classes de Foundry.

```ts
type GameType = 'circuit-routing' | 'data-breach' | 'signal-sync';
type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme' | 'custom';
type SessionStatus = 'inviting' | 'running' | 'paused' | 'retrying'
  | 'success' | 'failed' | 'cancelled';

type TimerConfig = { enabled: false } | { enabled: true; durationSec: number };
interface CommonConfig {
  id: string;
  schemaVersion: 1;
  name: string;
  terminalName: string;
  difficulty: Difficulty;
  timer: TimerConfig;
  maxAttempts: number;
  successMessage: string;
  failureMessage: string;
}
interface CircuitConfig {
  rows: number; cols: number;
  sourceCount: number; destinationCount: number;
  lockedCount: number;
}
interface BreachConfig {
  rows: number; cols: number;
  sequenceLength: number;
  bufferSize: number;
  optionalObjectiveCount: number;
}
interface SignalConfig {
  requiredAccuracyPct: number;
}
type GameConfig = CommonConfig & (
  | { type: 'circuit-routing'; params: CircuitConfig }
  | { type: 'data-breach'; params: BreachConfig }
  | { type: 'signal-sync'; params: SignalConfig }
);
interface SessionClock {
  deadlineMs: number | null;  // horloge réelle de référence, pas worldTime RP
  pausedRemainingMs: number | null;
}
interface SessionResult {
  status: 'success' | 'failed' | 'cancelled';
  reason: 'engine' | 'timeout' | 'gm' | 'disconnect' | 'technical';
  optionalObjectives: string[];
}
interface SessionBase {
  id: string;
  authorityUserId: string;
  participantUserId: string | null;
  revision: number;
  attempt: number;  // 0 avant inscription, 1..maxAttempts en jeu
  attemptId: string | null;
  status: SessionStatus;
  clock: SessionClock;
  result: SessionResult | null;
}
type Session = SessionBase & (
  | { config: Extract<GameConfig, {type:'circuit-routing'}>; board: CircuitState }
  | { config: Extract<GameConfig, {type:'data-breach'}>; board: BreachState }
  | { config: Extract<GameConfig, {type:'signal-sync'}>; board: SignalState }
);
interface LibraryData { schemaVersion: 1; games: GameConfig[]; }
```

Dans l'implémentation, préférer des unions discriminées corrélant également `type`, `config`, `board` et les actions, pour éviter les casts. Sérialiser des objets JSON purs. Un ID de configuration est indépendant de l'ID de session et de l'ID de tentative. Utiliser des UUID ou une fonction publique de génération d'identifiants. Valider tout JSON reçu au runtime ; les types TypeScript ne valident pas les messages réseau.

### 4.3 Persistance de la bibliothèque

**Proposition technique :** `game.settings.register` avec un paramètre `scope: 'world'`, `config: false`, contenant `LibraryData` et une version de schéma. Les modifications passent par un `LibraryRepository` et un MJ autorisé. Vérifier les permissions réelles des settings V14. Cette solution est adaptée à une liste simple. Les données world peuvent être accessibles en lecture aux clients : ne pas considérer `config: false` comme une protection de confidentialité. Ne pas enregistrer de solution, secret narratif non destiné aux joueurs, ou état d'une partie dans ce setting. Si la confidentialité de la bibliothèque devient nécessaire, utiliser un document natif à ownership MJ et tester sa visibilité réelle ; ce n'est pas une exigence de la V1.

Écrire une migration versionnée et non destructive. Gérer les conflits de modifications entre MJ via une seule autorité d'écriture ou un mécanisme de version ; ne pas écraser silencieusement une bibliothèque modifiée. Les états de session restent en mémoire, avec éventuellement un petit verrou technique éphémère si le prototype l'exige (aucun historique). En cas de redémarrage du monde, aucune reprise de session n'est promise : nettoyer le verrou et repartir sans partie.

### 4.4 Contrat moteur

```ts
type Outcome = 'ongoing' | 'success' | 'failure';
interface EngineStep<S> { state: S; outcome: Outcome; }
interface GameEngine<C, S, A> {
  validateConfig(config: C): string[];
  generate(config: C, rng: RandomSource): S;
  validateAction(state: S, action: A): boolean;
  applyAction(state: S, action: A): EngineStep<S>;
  getOutcome(state: S): Outcome;
}
interface RandomSource { next(): number; }
```

Injecter un PRNG reproductible pour les tests ; en production générer une nouvelle graine par défi. Les solutions servant à vérifier la génération ne sont pas incluses dans le snapshot public. Ne pas transmettre de graine si elle permet de régénérer directement une solution cachée. Signal Sync montre volontairement la courbe cible ; ne pas afficher ses valeurs numériques exactes dans l'UI du joueur.

## 5. Synchronisation multijoueur

### 5.1 Autorité et limites de sécurité

**Proposition technique :** une instance MJ active est l'autorité de la session ; elle valide les commandes, attribue la place, applique les moteurs, calcule le résultat et diffuse un état versionné. Ce n'est pas un serveur de jeu dédié. Les autres MJ observent et, si nécessaire, adressent leurs commandes à cette autorité. Pour V1, privilégier un seul MJ opérateur.

Le socket natif d'un module Foundry relaie les messages entre clients (`socket: true` dans le manifeste, namespace `module.nexus-mini-games`). Ne pas traiter un champ `userId` envoyé par un client comme une identité authentifiée : vérifier au prototype les métadonnées réellement fournies par V14. Si le transport brut ne permet pas une attribution fiable, faire passer les commandes qui exigent une identité (inscription, actions, commandes MJ) par un mécanisme de documents natifs dont les permissions et l'identité de modification sont validées par Foundry, par exemple un canal d'intentions à ownership par utilisateur, puis réserver les sockets à la diffusion réactive. Valider la conception concrète au P0. Nettoyer ces éventuels documents temporaires.

Exigence : les spectateurs ne peuvent pas jouer depuis l'UI et leurs intentions non autorisées sont rejetées par l'autorité. Ne pas prétendre à un anti-triche absolu dans une architecture client-side : les utilisateurs ayant accès aux outils développeur et aux données publiques peuvent inspecter le jeu, et un MJ hostile contrôle son propre client. Documenter toute limite résiduelle ; ne pas désactiver les vérifications sous prétexte que les joueurs sont de confiance.

Un seul propriétaire de session publique par monde. Sérialiser les demandes entrantes dans une file d'exécution. Premier inscrit = première demande valide traitée par cette autorité (pas l'heure de clic déclarée par le navigateur). Le choix d'autorité et la prévention de deux lancements simultanés par deux MJ doivent être prototypés. Proposition de secours V1 : autoriser uniquement un MJ actif désigné (élection déterministe vérifiée avec les utilisateurs actifs), refuser le lancement tant que la désignation est ambiguë. En cas de perte de l'autorité, annuler la session dès détection, fermer ou permettre au MJ suivant de clôturer ; ne pas promettre un basculement sans perte.

### 5.2 Protocole logique

```ts
interface Envelope<P> {
  protocolVersion: 1;
  messageId: string;
  sessionId: string | null;
  attemptId: string | null;
  expectedRevision?: number;
  payload: P;
}
```

| Message | Sens logique | Rôle |
|---|---|---|
| `INVITATION` | Autorité → tous | Invitation et configuration publique |
| `JOIN_REQUEST` | Joueur → autorité | Demande de participation |
| `JOIN_ACCEPTED` / `JOIN_REJECTED` | Autorité → demandeur | Résultat de la demande |
| `PLAYER_ACTION` | Participant → autorité | Intention spécifique au moteur |
| `GM_COMMAND` | MJ → autorité | Commande de session |
| `STATE_SNAPSHOT` | Autorité → tous | État public, révision, horloge |
| `SYNC_REQUEST` | Client → autorité | Demande de snapshot courant |
| `SESSION_CLOSED` | Autorité → tous | Fermeture et invalidation de l'état |
| `ACTION_REJECTED` | Autorité → demandeur | Refus ou désynchronisation |

Les sens sont logiques ; si le socket diffuse à tous, le client filtre les destinataires, sans confondre filtrage et confidentialité. N'y inclure aucun secret. Valider taille, schéma, type de message, rôle authentifié selon le transport retenu, identifiants, état de session, tentative et révision. Rejeter les actions sur une ancienne session, une tentative précédente, une session en pause ou un résultat. Dédupliquer les `messageId` dans la session ; limiter les files et les débits abusifs.

Pour la V1, préférer snapshots complets versionnés après les actions acceptées (petits plateaux) plutôt qu'un protocole de deltas complexe. Une action discrète (rotation, sélection, undo, validation) est traitée de manière ordonnée ; attendre l'accusé ou mettre en file locale. Pour les sliders, coalescer les mouvements (proposition 10–20 Hz maximum), envoyer la valeur finale et afficher une interpolation uniquement visuelle. Ne pas perdre la valeur finale. Toutes les décisions de succès sont prises sur les valeurs acceptées par l'autorité, pas sur une prévisualisation optimiste. L'autorité applique une révision croissante ; les clients ignorent les snapshots anciens et demandent resynchronisation en cas de doute. Les animations ne sont pas des décisions de jeu.

### 5.3 Chronomètre partagé

Utiliser une horloge réelle de référence. Explorer `game.time.serverTime` si disponible publiquement et stable sur V14 (voir GameTime), sinon synchroniser une horloge avec l'autorité. Ne jamais utiliser le temps de campagne `worldTime`. L'autorité stocke une échéance absolue ; chaque client affiche `max(0, deadline - now)` à partir du même référentiel. Ne pas diffuser chaque seconde. Le MJ décide de l'expiration et la confirme par snapshot. Les clients n'annoncent jamais une réussite/échec définitif localement. Un tick de vérification et les commandes entrantes doivent converger vers une seule transition terminale. Si une action arrive à l'échéance ou après, proposition : l'expiration est prioritaire selon l'horloge de l'autorité. Ne pas accepter les horodatages du joueur pour prolonger le temps.

Pause : calculer le restant, supprimer l'échéance active et geler les actions. Reprise : nouvelle échéance à partir du restant. Ajout/retrait : recalculer l'échéance ou le restant en pause. Nouvelle tentative : délai réinitialisé à la durée configurée après génération. Sans chrono : aucune échéance. Relance : nouveau chrono et nouvelles tentatives. Arrêter et nettoyer les timers à chaque transition terminale.

### 5.4 Connexions, resynchronisation et nettoyage

Écouter le hook public `userConnected` pour les connexions/déconnexions, et utiliser les hooks `init` et `ready` pour l'initialisation. Un spectateur rejoignant le monde pendant l'invitation, la partie, la pause ou le résultat demande un snapshot et ouvre la fenêtre correspondante. Un changement de scène ne ferme ni ne redémarre la partie. Un joueur qui se reconnecte après annulation ne récupère pas sa place. Une session terminale reste visible jusqu'à clôture. L'autorité qui se reconnecte ne restaure pas silencieusement une partie annulée.

Au P0, tester également le rechargement du navigateur, les changements de connexion et la perte d'autorité. Prévoir un timeout de resynchronisation et une commande de récupération pour le MJ. Une fenêtre bloquée ne doit jamais rendre le client Foundry inutilisable après disparition de l'autorité ; prévoir une fermeture de secours après constat d'échec technique, exception à la clôture ordinaire.

## 6. Moteur Circuit Routing

### 6.1 Règles validées

Une grille présente des composants électriques rotatifs. Le joueur relie une ou plusieurs sources à toutes les destinations. Un clic sur une pièce non verrouillée effectue une rotation de 90° dans le sens horaire. Les pièces verrouillées ne peuvent pas tourner. Aucune limite du nombre de rotations. Seul le chrono, s'il est activé, limite le temps.

**Réussite :** toutes les destinations sont alimentées. Les branches ouvertes, connexions inutilisées, circuits isolés et boucles ne provoquent aucun échec. Pas d'obligation de connecter toutes les sources ni tous les composants. Les destinations peuvent être alimentées par n'importe quelle source. Le circuit est un puzzle fictif, pas un modèle électrique réel.

### 6.2 Modèle et algorithme

```ts
type Direction = 0 | 1 | 2 | 3; // N E S W
interface CircuitTile {
  portsMask: number; // 4 bits dans l'ordre N E S W
  rotation: 0 | 1 | 2 | 3;
  locked: boolean;
}
interface CircuitTerminal {
  id: string; row: number; col: number;
  outwardPort: Direction;
  kind: 'source' | 'destination';
}
interface CircuitState {
  rows: number; cols: number;
  tiles: CircuitTile[];
  terminals: CircuitTerminal[];
  poweredTiles: number[];
  poweredDestinationIds: string[];
  rotations: number; // facultatif, information non limitante
}
type CircuitAction = { type: 'rotate'; row: number; col: number };
```

Types graphiques : ligne droite, coude, T et croix ; pièces terminales à une seule sortie possibles si le générateur en a besoin. Les sources et destinations sont attachées à des ports extérieurs de bordure. Chaque port de terminal est unique. Une pièce est alimentée uniquement si le port extérieur de la source est ouvert ou si une chaîne de connexions réciproques la relie à une source. Une destination est alimentée si sa pièce est atteinte et son port extérieur ouvert.

Recalculer par parcours BFS/DFS multisource à chaque rotation : initialiser les pièces de source ouvertes ; visiter les voisins dans les limites de la grille uniquement si les deux ports opposés sont présents ; éviter les boucles via un ensemble `visited`. La réussite est `poweredDestinationIds.length === destinationCount`. Les listes dérivées doivent être calculées par le moteur, non fournies par le client.

### 6.3 Génération garantie réalisable

1. Choisir les ports extérieurs distincts de sources et destinations ; vérifier que la bordure peut les accueillir.
2. Construire un graphe de chemins reliant chaque destination à au moins une source, en respectant les voisins orthogonaux. Les chemins peuvent se rejoindre.
3. Convertir les arêtes en masques de ports et ajouter les ports de bordure. Compléter les cases non utilisées avec des pièces distractrices compatibles.
4. Vérifier la réussite de l'orientation solution avec le même BFS que le moteur.
5. Choisir les pièces verrouillées dans leur orientation solution. Mélanger les pièces libres (rotations réellement distinctes pour leur symétrie).
6. Vérifier que le plateau initial n'est pas déjà réussi et que la solution connue respecte les verrous ; régénérer sinon. Nombre d'essais de génération borné ; ne jamais livrer une grille impossible ou déjà gagnée. En cas d'impossibilité, erreur contrôlée au MJ.

L'algorithme de génération n'a pas besoin de prouver l'unicité de la solution. Conserver le témoin de solution uniquement pendant la génération ou dans les tests.

### 6.4 Préréglages proposés

| Paramètre | Facile | Normal | Difficile | Extrême |
|---|---:|---:|---:|---:|
| Grille | 4×4 | 5×5 | 6×6 | 7×7 |
| Sources | 1 | 1 | 1 | 2 |
| Destinations | 1 | 2 | 3 | 4 |
| Pièces verrouillées | 0 | 2 | 4 | 6 |
| Temps (si activé) | 90 s | 60 s | 45 s | 30 s |

Paramètres avancés proposés : lignes/colonnes 3–10, sources 1–4, destinations 1–6, verrous 0–10 et toujours inférieurs au nombre de cases. Valider les combinaisons par le générateur. Aucune limite de rotations ne doit apparaître dans l'éditeur.

### 6.5 UI

Grille SVG ou HTML/CSS responsive, source(s) et destination(s) visibles au bord exact des cases concernées. Lignes grises pour les pièces non alimentées, turquoise lumineux pour les connexions alimentées, destinations vertes avec icône de confirmation, cadenas sur les pièces verrouillées. Animer les rotations sans retarder la logique. Indiquer « Destinations alimentées : X/Y ». Toutes les cases et états sont identiques pour les spectateurs, avec boutons désactivés. Clavier : tabulation et Entrée/Espace pour tourner. Aucun son de rotation.

## 7. Moteur Data Breach

### 7.1 Règles validées

Le joueur reconstitue des séquences dans une matrice de codes hexadécimaux fictifs. Première sélection dans la première ligne. Deuxième sélection dans la colonne de la première case. Troisième sélection dans la ligne de la deuxième case. Alterner ainsi colonne / ligne jusqu'à la limite du buffer. Une même case ne peut pas être sélectionnée deux fois dans une même tentative. Les valeurs peuvent être répétées dans des cases distinctes.

Un objectif principal est obligatoire ; les autres objectifs sont facultatifs. Les sélections sont annulables librement. La réussite principale ne dépend jamais des objectifs secondaires.

**Proposition à confirmer au test de gameplay :** chaque objectif est reconnu lorsqu'une séquence contiguë exacte apparaît dans le buffer (les séquences peuvent se chevaucher). Le joueur peut retirer la dernière sélection autant de fois qu'il veut, revenir jusqu'au buffer vide, et reprendre à partir de la contrainte ligne/colonne recalculée. La validation finale est un bouton « Valider » explicite : ne pas déclencher la réussite dès que l'objectif principal est trouvé, afin de laisser le temps de poursuivre les objectifs secondaires ou d'annuler. Même si le buffer est plein, l'undo reste disponible. Valider sans objectif principal déclenche un échec de tentative, avec avertissement/confirmation. L'expiration du chrono est un échec de tentative, y compris si le principal est présent mais non validé ; l'UI indique clairement qu'il reste à valider. Un objectif secondaire obtenu puis annulé n'est plus obtenu.

### 7.2 Exemple concret

Exemple avec un objectif principal et un secondaire, tous deux atteignables avec cinq sélections :

```text
BD A7 3F E9 55
C2 55 E9 9B A7
E9 3F 55 C2 BD
9B BD A7 E9 3F
55 C2 E9 A7 9B

(1,2) A7 -> (3,2) 3F -> (3,4) C2 -> (2,4) 9B -> (2,3) E9
Buffer = A7 3F C2 9B E9
Principal A7 3F C2 : réussi
Secondaire C2 9B E9 : réussi
```

### 7.3 Modèle et moteur

```ts
interface Cell { row: number; col: number; }
interface BreachObjective { id: string; codes: string[]; required: boolean; }
interface BreachState {
  matrix: string[][];
  bufferSize: number;
  path: Cell[];
  objectives: BreachObjective[];
  matchedObjectiveIds: string[];
  submitted: boolean;
}
type BreachAction = {type:'select'; cell:Cell} | {type:'undo'} | {type:'submit'};
```

`path` est la seule source du buffer ; dériver les codes et les objectifs. Valider la case dans les limites, la contrainte d'axe, la non-réutilisation et la capacité avant chaque sélection. Après undo, recalculer la longueur du chemin, la contrainte suivante et tous les objectifs. Le buffer est plein si `path.length === bufferSize` ; les nouvelles sélections sont refusées, pas l'undo. `submit` termine la tentative, réussite si le principal est présent, échec sinon. Ne pas récompenser plusieurs fois un même objectif secondaire s'il apparaît deux fois. Pas de suppression d'une case au milieu du chemin ; undo LIFO uniquement, pour maintenir les règles de déplacement.

### 7.4 Génération garantie réalisable

Générer d'abord un chemin témoin de cellules distinctes qui respecte l'alternance. Placer les codes des objectifs le long de ce chemin. Privilégier les chevauchements entre séquences pour faire tenir plusieurs objectifs dans le buffer. Remplir ensuite les autres cases de codes aléatoires de 2 caractères. Vérifier indépendamment le chemin témoin et la présence de l'objectif principal. **Proposition :** garantir également la possibilité d'atteindre tous les objectifs secondaires au cours d'une même tentative avec le buffer configuré, sans les rendre obligatoires. Pour éviter des objectifs artificiellement identiques, imposer des séquences distinctes et au moins un caractère différent. Rejeter les combinaisons impossibles (buffer inférieur à la longueur d'objectif, objectifs distincts impossibles avec cette configuration, chemin trop long). Limiter le nombre de régénérations et retourner une erreur utile. Aucun plateau, chemin solution ni graine de génération ne doit être sauvegardé dans la bibliothèque.

### 7.5 Préréglages proposés

| Paramètre | Facile | Normal | Difficile | Extrême |
|---|---:|---:|---:|---:|
| Matrice | 4×4 | 5×5 | 6×6 | 7×7 |
| Longueur des séquences | 3 | 4 | 5 | 6 |
| Buffer | 4 | 6 | 8 | 10 |
| Objectif principal | 1 | 1 | 1 | 1 |
| Objectifs secondaires | 0 | 1 | 1 | 2 |
| Temps (si activé) | 90 s | 60 s | 45 s | 30 s |

Paramètres avancés proposés : dimensions 3–10, longueur 2–8, buffer 2–15 et ≤ nombre de cases, secondaires 0–3. Valider la faisabilité réelle, pas seulement les plages indépendantes. Les préréglages doivent tous réussir les tests de génération.

### 7.6 UI

Matrice de codes monospacés, cases sélectionnables clairement mises en évidence (axe permis, contour et icône), cases utilisées désactivées, buffer visible et objectifs principal/secondaires explicitement distingués. Indication dynamique « Sélectionnez dans la colonne X » ou « Sélectionnez dans la ligne Y ». Boutons Annuler la dernière sélection et Valider pour le participant. Présenter l'état de chaque objectif en temps réel ; aucun effet sur Foundry ou le RP. Les spectateurs voient les mêmes codes et la même progression.

## 8. Moteur Signal Sync

### 8.1 Règles validées

Deux signaux sont affichés : la référence fixe et le signal contrôlé par le participant. Celui-ci modifie la fréquence, l'amplitude et la phase à l'aide de trois sliders. La réussite est automatique dès que la précision requise est atteinte. Pas de bouton Valider, pas de maintien pendant plusieurs secondes, pas de signal mobile, même en difficulté extrême. Le chrono facultatif rend le défi urgent sans modifier la règle de réussite.

### 8.2 Modèle et calcul proposés

```ts
interface Wave { frequency: number; amplitude: number; phase: number; }
interface SignalState {
  target: Wave;
  player: Wave;
  requiredAccuracyPct: number;
  accuracyPct: number;
}
type SignalAction = {type:'set-wave'; wave: Wave};
```

Plages proposées conformes au prototype : fréquence 1–5 par pas de 0,1 ; amplitude 10–80 par pas de 1 ; phase 0–355° par pas de 5° (360° équivaut à 0°). Les unités affichées peuvent être Hz, mV et degrés, mais restent des conventions ludiques. Le rendu représente une fenêtre de référence fixe d'une durée conventionnelle d'une seconde. La courbe peut être dessinée dans un SVG via `y(t) = A * sin(2*pi*f*t + phase*pi/180)` pour `0 <= t <= 1`, échelle et origine communes à toutes les courbes.

Utiliser la distance circulaire pour la phase :

```ts
const deltaPhase = Math.abs(player.phase - target.phase) % 360;
const phaseError = Math.min(deltaPhase, 360 - deltaPhase);
const accuracy = Math.max(0, Math.min(100,
  100 - 22 * Math.abs(player.frequency - target.frequency)
      - 0.65 * Math.abs(player.amplitude - target.amplitude)
      - 0.22 * phaseError
));
```

Ces coefficients sont proposés, à équilibrer par les tests. Pour éviter les erreurs flottantes à la frontière du seuil, utiliser des pas entiers indexés (fréquence en dixièmes, phase en degrés) et une précision de score déterministe, par exemple centièmes de point. L'affichage peut arrondir à un chiffre après la virgule, mais ne doit jamais afficher un score apparemment suffisant sans réussite ; choisir une règle d'affichage cohérente avec la comparaison. L'autorité recalcule le score à chaque valeur reçue, après validation des plages et quantification. Le client ne transmet pas son score. Réussite lorsque `accuracy >= requiredAccuracyPct`. La réussite prend effet à l'acceptation de l'action, avant une expiration ultérieure ; si l'action arrive à l'échéance ou après, la règle de priorité du chrono s'applique.

### 8.3 Génération

Choisir une cible sur les valeurs réellement accessibles des sliders. Choisir des valeurs initiales différentes, dont le score est strictement sous le seuil. Vérifier que la cible exacte produit 100 %. Régénérer si l'état initial gagne déjà. Cible fixe et immuable pendant toute la tentative ; seule une nouvelle tentative ou session la change. Ne pas fournir une aide numérique exacte de la cible dans l'interface, bien que ses données soient nécessaires pour tracer la courbe et puissent être inspectées dans un client modifié.

### 8.4 Préréglages proposés

| Paramètre | Facile | Normal | Difficile | Extrême |
|---|---:|---:|---:|---:|
| Correspondance requise | 90 % | 95 % | 97 % | 99 % |
| Temps (si activé) | 90 s | 60 s | 40 s | 25 s |
| Cible mobile | Non | Non | Non | Non |
| Stabilisation imposée | 0 s | 0 s | 0 s | 0 s |

Paramètre avancé initial : précision requise 80–100 % (proposition). Les plages de sliders sont communes à tous les préréglages V1. Le score cible est atteignable même à 100 %.

### 8.5 UI

Oscilloscope sur fond sombre quadrillé. Courbe du joueur turquoise continue, référence orange pointillée ; légende explicite. Afficher score, seuil et barre de progression, chrono si activé. Trois sliders contrôlables au clavier avec valeurs numériques de la courbe joueur. Les mouvements doivent être visibles en direct chez tous les spectateurs, sans rerender complet à chaque déplacement. Succès immédiat en vert lorsque le seuil est franchi, puis écran de résultat.

## 9. Direction artistique et accessibilité

Charte commune : terminal industriel futuriste, sobre, sans esthétique magique. Le module reste utilisable dans d'autres univers de JDR.

| Token CSS proposé | Valeur | Usage |
|---|---|---|
| `--nmg-bg` | `#0B141C` | Fond |
| `--nmg-panel` | `#111F29` | Panneaux |
| `--nmg-border` | `#30414B` | Séparateurs |
| `--nmg-accent` | `#62C6CD` | Signal, interactions, progression |
| `--nmg-text` | `#E5F0F3` | Texte principal |
| `--nmg-muted` | `#98B0BE` | Informations secondaires |
| `--nmg-warning` | `#EFAC63` | Cible, temps faible |
| `--nmg-success` | `#78D8A0` | Réussite |
| `--nmg-danger` | `#EF7777` | Échec |

CSS limité aux racines `.nexus-mini-games` pour ne pas modifier Foundry ni les autres modules. Police lisible, codes monospacés, chiffres tabulaires. Aucun texte important uniquement en couleur. Prévoir focus visible, contrastes suffisants, navigation clavier et `prefers-reduced-motion`. Les plateaux doivent rester lisibles lorsque la fenêtre est réduite. Les fenêtres des spectateurs ne doivent pas intercepter les commandes de jeu hors de leur propre contenu.

Sons uniquement en cas de résultat final réussi/échoué. Deux fichiers courts originaux ou correctement licenciés, chargés localement. Lecture une seule fois par session et par client ; pas de doublon après snapshot ou reconnexion. Respecter les restrictions d'autoplay du navigateur, les réglages de volume et les préférences locales. Si l'audio n'est pas disponible, l'interface reste entièrement fonctionnelle.

## 10. Intégration Foundry V14

### 10.1 Architecture de fichiers proposée

```text
nexus-mini-games/
├── module.json
├── package.json
├── tsconfig.json
├── vite.config.ts
├── README.md
├── src/
│   ├── main.ts
│   ├── core/
│   │   ├── types.ts
│   │   ├── validation.ts
│   │   ├── random.ts
│   │   └── clock.ts
│   ├── library/
│   │   ├── repository.ts
│   │   ├── presets.ts
│   │   └── migrations.ts
│   ├── engines/
│   │   ├── contract.ts
│   │   ├── registry.ts
│   │   ├── circuit-routing/{types,generator,reducer,solver}.ts
│   │   ├── data-breach/{types,generator,reducer,objectives}.ts
│   │   └── signal-sync/{types,generator,reducer,score}.ts
│   ├── session/
│   │   ├── manager.ts
│   │   ├── reducer.ts
│   │   ├── authority.ts
│   │   ├── transport.ts
│   │   ├── protocol.ts
│   │   └── synchronization.ts
│   ├── foundry/
│   │   ├── hooks.ts
│   │   ├── controls.ts
│   │   ├── settings.ts
│   │   ├── chat.ts
│   │   └── audio.ts
│   └── ui/
│       ├── library-app.ts
│       ├── editor-app.ts
│       ├── invitation-app.ts
│       ├── session-app.ts
│       ├── preview-app.ts
│       └── games/
├── templates/
├── styles/
├── lang/{fr,en}.json
├── assets/audio/
└── tests/{unit,integration,fixtures}/
```

Les fichiers ci-dessus sont indicatifs ; les groupes `{...}.ts` signifient plusieurs fichiers distincts. Aucune nécessité de React pour V1 : ApplicationV2 + SVG/DOM léger suffit. Si un autre framework est choisi, éviter les bundles lourds et conserver la séparation moteur/UI.

### 10.2 Manifeste minimal de départ

```json
{
  "id": "nexus-mini-games",
  "title": "Nexus Mini Games",
  "description": "Mini-jeux immersifs et synchronisés, indépendants du système de jeu.",
  "version": "0.1.0",
  "compatibility": { "minimum": "14", "verified": "14", "maximum": "14" },
  "esmodules": ["dist/main.js"],
  "styles": ["styles/nexus-mini-games.css"],
  "socket": true,
  "languages": [
    { "lang": "fr", "name": "Français", "path": "lang/fr.json" },
    { "lang": "en", "name": "English", "path": "lang/en.json" }
  ]
}
```

Vérifier le manifeste sur l'installation V14 cible. Mettre `verified` au build effectivement testé avant publication. Ne pas inclure de liens manifest/download fictifs ; les renseigner quand le dépôt et la release existent. Aucune relation vers un système ou un module obligatoire.

### 10.3 API à utiliser / vérifier

- `Hooks.once('init', ...)` : enregistrement des settings, hooks et services.
- `Hooks.once('ready', ...)` : initialiser transport, état local et demande de synchronisation.
- `getSceneControlButtons` : entrée de menu MJ si le prototype confirme le format V14 ; prévoir l'entrée alternative `registerMenu` dans les paramètres.
- `foundry.applications.api.ApplicationV2` et `HandlebarsApplicationMixin` : fenêtres et templates ; vérifier la fermeture non autorisée, la mise à jour partielle et le redimensionnement.
- `game.settings` : bibliothèque et préférences ; vérifier le schéma et les permissions.
- `game.socket` : relais de messages ; vérifier le transport et l'identité, conformément à la section 5.
- `userConnected` : détection des connexions et déconnexions.
- `game.time` / `GameTime` : horloge de référence ; confirmer le comportement en V14.
- `ChatMessage.create` : publication du résultat final (contenu échappé).
- `game.audio` / `AudioHelper` : jouer localement les deux sons ; confirmer les signatures.

Ne pas utiliser les noms de méthodes inventés dans les modèles comme s'ils étaient des méthodes Foundry. Les signatures ci-dessus doivent être confirmées sur la version installée. Les modèles et services métier peuvent être testés hors Foundry.

### 10.4 Hygiène technique

Échapper les chaînes du MJ et les noms utilisateurs dans le HTML et le chat ; ne pas utiliser de HTML arbitraire ni `eval`. Éviter les accès directs aux bases internes. Ne pas injecter de styles globaux. Désinscrire les listeners et annuler les timers lors de la fermeture. Prévenir les doubles abonnements en cas de réouverture d'application. Nettoyer tous les états publics lors d'un arrêt. Éviter le rerender de la fenêtre complète sur les sliders. Prévoir des logs techniques activables par le MJ, sans journal de parties et sans afficher des solutions.

## 11. Roadmap de développement

| Phase | Objectif | Sortie attendue |
|---|---|---|
| P0 | Prototypes Foundry V14 | ApplicationV2, persistance, permissions, socket/identité, deux inscriptions simultanées, chrono, connexion/déconnexion, fermeture globale |
| P1 | Fondation | Manifeste, TypeScript, build, tests, localisation, thèmes |
| P2 | Bibliothèque | Liste, CRUD, duplication, configuration, préréglages, preview |
| P3 | Sessions | Invitation, autorité, inscription atomique, fenêtres, état versionné, commandes MJ, tentatives et chrono avec moteur factice |
| P4 | Circuit Routing | Générateur, BFS, UI, tests de solvabilité |
| P5 | Data Breach | Générateur, règles de chemin, undo, objectifs et validation |
| P6 | Signal Sync | Score, génération, sliders synchronisés, rendu SVG |
| P7 | Finitions | Résultats, chat, sons, accessibilité, reconnexions, performances |
| P8 | Release 1.0 | Tests réels V14 multiclients, compatibilité multi-systèmes, documentation d'installation, archive installable |

Commencer par P0 avant les trois moteurs. Le principal risque n'est pas le puzzle lui-même mais la synchronisation et l'autorité multijoueur. Valider au minimum avec un MJ et deux comptes joueurs réels, puis avec deux systèmes de jeu distincts. Aucun système n'est requis pour les tests unitaires des moteurs.

## 12. Critères d'acceptation

### Bibliothèque et indépendance

- [ ] A01 : le module s'installe et fonctionne dans Foundry V14 sans dépendance à un autre module ou système particulier.
- [ ] A02 : le MJ accède au menu, les joueurs ne peuvent pas administrer la bibliothèque.
- [ ] A03 : création et édition d'une configuration de chaque type ; valeurs invalides refusées.
- [ ] A04 : duplication indépendante et suppression confirmée.
- [ ] A05 : les configurations survivent au rechargement du monde.
- [ ] A06 : les paramètres avancés et les préréglages sont disponibles ; le changement de difficulté restaure correctement les valeurs.
- [ ] A07 : le preview n'ouvre aucune fenêtre chez les joueurs, ne crée aucun chat et ne réserve pas de session publique.

### Session et réseau

- [ ] A08 : invitation automatiquement visible chez tous les joueurs connectés, sans contrainte de scène.
- [ ] A09 : deux inscriptions quasi simultanées n'attribuent qu'un seul participant.
- [ ] A10 : démarrage sans compte à rebours ni approbation supplémentaire.
- [ ] A11 : toutes les fenêtres publiques s'ouvrent automatiquement ; les spectateurs et le MJ observent le même plateau.
- [ ] A12 : une session publique empêche un second lancement, y compris avec deux MJ ; la relance remplace l'ancienne proprement.
- [ ] A13 : les actions non autorisées, mal formées, périmées, dupliquées et visant une autre tentative sont rejetées.
- [ ] A14 : une suite d'actions acceptées converge vers le même état chez tous les clients.
- [ ] A15 : les actions des sliders sont répliquées en direct, valeur finale comprise, sans saturation réseau.
- [ ] A16 : un spectateur arrivé en cours de session obtient le bon état ; changer de scène ne modifie pas la partie.
- [ ] A17 : la déconnexion du participant annule la session ; aucun joueur ne récupère automatiquement sa place.
- [ ] A18 : la perte de l'autorité est traitée sans laisser une fenêtre définitivement bloquée.
- [ ] A19 : l'utilisateur ne ferme pas la fenêtre publique ordinaire avant clôture ; la clôture MJ ferme toutes les fenêtres.

### Chronomètre, commandes, résultat

- [ ] A20 : les chronos des clients affichent la même échéance ; le MJ est seul décideur de l'expiration.
- [ ] A21 : pause bloque les interactions et fige le temps ; reprise conserve le restant.
- [ ] A22 : ajout/retrait de temps est partagé ; zéro déclenche la bonne transition.
- [ ] A23 : sans chronomètre, aucun timeout n'interrompt le jeu et ±temps sont désactivés.
- [ ] A24 : nouvelle tentative = nouveau défi, même participant, délai réinitialisé et compteur incrémenté.
- [ ] A25 : dernière tentative échouée produit le résultat final ; aucune tentative supplémentaire.
- [ ] A26 : réussite/échec forcés par le MJ produisent directement le résultat final.
- [ ] A27 : relance manuelle = nouvelle invitation ouverte à tous, aucun ancien participant réservé.
- [ ] A28 : annulation distincte d'échec, clôture distincte d'annulation.
- [ ] A29 : un seul message de chat par résultat terminal et aucun historique dédié.
- [ ] A30 : résultat visible jusqu'à clôture ; sons uniquement pour réussite/échec final, une fois par client.

### Circuit Routing

- [ ] A31 : rotation horaire de 90° ; pièce verrouillée inchangée.
- [ ] A32 : connexion réciproque requise ; BFS correct avec boucles, sources multiples et bords.
- [ ] A33 : victoire lorsque toutes les destinations sont alimentées, même avec branches ouvertes.
- [ ] A34 : aucune limite de rotations ; un puzzle initial n'est jamais déjà gagné.
- [ ] A35 : les orientations solutions de chaque puzzle généré respectent les verrous et alimentent les destinations.

### Data Breach

- [ ] A36 : première ligne obligatoire puis alternance colonne/ligne ; pas de réutilisation de cellule.
- [ ] A37 : buffer limité ; undo libre, même buffer plein ; contrainte suivante recalculée.
- [ ] A38 : objectif principal suffit à la réussite lors de validation ; secondaires réellement facultatifs.
- [ ] A39 : objectifs recalculés après undo ; aucune récompense automatique.
- [ ] A40 : chaque configuration acceptée produit au moins un chemin témoin valide pour le principal ; vérifier la garantie proposée des secondaires.

### Signal Sync

- [ ] A41 : les trois paramètres sont accessibles, bornés et quantifiés.
- [ ] A42 : erreur de phase circulaire (355°/0°) correcte ; score borné et déterministe.
- [ ] A43 : cible fixe durant toute la tentative ; génération accessible à 100 % et départ non réussi.
- [ ] A44 : réussite immédiate au seuil, sans validation ni stabilisation.
- [ ] A45 : chronomètre et actions concurrentes ne produisent pas de double résultat.

### Présentation et qualité

- [ ] A46 : thème Nexus uniforme, fenêtres redimensionnables, actions clavier et contraste lisible.
- [ ] A47 : noms/messages personnalisés correctement affichés et échappés.
- [ ] A48 : absence de modifications des Actors, Items, ressources, scènes, jets et systèmes de jeu.
- [ ] A49 : aucune fuite de listeners/timers après vingt sessions successives.
- [ ] A50 : README, manifeste et archive de release valides sur le build V14 testé.

## 13. Plan de tests

### Tests unitaires (Vitest proposé)

- Moteurs : transitions valides/invalides, impossibilité de mutation d'entrée, validation des configs, cas limites, score.
- Générateurs : tester chaque préréglage sur au moins 500 graines reproductibles, et un échantillon de configurations avancées. Vérifier le chemin/orientation témoin et le non-succès initial. Les tests ne prouvent pas à eux seuls la solvabilité universelle ; la vérification à la génération reste obligatoire.
- Circuit : masques et rotations 4 fois, symétries, bords, connexions réciproques, chemins multiples, pièces verrouillées et boucles.
- Data : axe initial, alternance, undo jusqu'à zéro, buffer plein, séquences contiguës, chevauchements, principal seul, objectifs facultatifs, absence de validation.
- Signal : quantification, distances circulaires, seuil exact, score initial et cible exacte.
- Sessions : états, verrou, déduplication, révisions, essais, chrono sur horloge injectée, actions à l'expiration, résultats forcés.

### Tests d'intégration Foundry

| Scénario | Conditions |
|---|---|
| Parcours nominal | 1 MJ, 1 participant, 2 spectateurs |
| Course inscription | Deux comptes cliquant simultanément |
| Course lancement | Deux MJ et un seul verrou |
| Latence | Simuler retard, messages dupliqués/hors ordre, perte d'un snapshot |
| Déconnexion | Participant, spectateur, MJ autorité séparément |
| Reconnexion | Rejoindre à l'invitation, pendant jeu, pause et résultat |
| Sécurité | Un spectateur tente des actions ou commandes forgées ; vérifier l'identité du transport retenu |
| Cycle de vie | Relances, annulations, clôtures, changement de scène, reload |
| Audio | Autoplay bloqué, volume réduit, rejoin après résultat |
| Compatibilité | Deux systèmes Foundry distincts, sans modules dépendants |

Objectifs de confort proposés : actions répliquées en moins de 250 ms sur LAN sain, affichage de chrono généralement aligné à moins de 250 ms hors latence extrême. Mesurer, ne pas annoncer une garantie universelle. Tester un joueur à faible FPS. Limiter le trafic slider et ne pas persister chaque interaction. Tester le temps de génération des préréglages et imposer des bornes d'exécution.

## 14. Points ouverts et décisions d'implémentation proposées

Le cadrage fonctionnel est terminé. Les choix suivants ont été ajoutés pour rendre le développement concret ; ils peuvent être modifiés sans changer la vision du module :

- Valeurs exactes des préréglages, plages avancées, valeurs par défaut et coefficients de Signal Sync : équilibrage à tester.
- Data Breach : correspondance par sous-séquence contiguë, undo LIFO, validation explicite pour permettre les secondaires, échec à l'expiration même si le principal non validé. Ce dernier comportement est un choix proposé, pas un arbitrage explicite du concepteur.
- Garantir une solution réalisant tous les objectifs secondaires de Data Breach, bien qu'ils restent facultatifs.
- Nouvelle tentative automatique après un court état de transition, avec le même joueur et sans résultat final intermédiaire.
- Relance d'une session non terminée : annulation puis nouvelle invitation ; une annulation n'a pas de son.
- Architecture ApplicationV2/Handlebars, TypeScript/Vite, stockage world settings, messages réseau et mécanisme d'autorité : propositions à valider au P0.
- Perte du MJ autorité, récupération d'une fenêtre bloquée, gestion de deux MJ, confidentialité et attribution des messages : prototypes obligatoires ; pas d'anti-triche absolu promis.
- Le chat natif conserve ses messages ; pas de stockage historique spécifique.
- Les maquettes précédentes étaient des prototypes conceptuels, pas des implémentations Foundry testées.

## 15. Références techniques officielles

Documentation consultée pour la rédaction ; aucune exécution dans une instance Foundry n'a été effectuée. Les signatures exactes et permissions doivent être vérifiées sur le build cible.

- API publique V14 : https://foundryvtt.com/api/v14/
- Introduction au développement de modules, manifeste, socket et hooks : https://foundryvtt.com/article/module-development/
- API ApplicationV2 : https://foundryvtt.com/api/v14/modules/foundry.applications.api.html
- HandlebarsApplicationMixin : https://foundryvtt.com/api/v14/functions/foundry.applications.api.HandlebarsApplicationMixin.html
- Hooks et événements V14 : https://foundryvtt.com/api/v14/modules/hookEvents.html
- Hook de connexion : https://foundryvtt.com/api/functions/hookEvents.userConnected.html
- Settings et permissions : https://foundryvtt.com/article/settings/
- WorldSettings : https://foundryvtt.com/api/v14/classes/foundry.documents.collections.WorldSettings.html
- GameTime : https://foundryvtt.com/api/v14/classes/foundry.helpers.GameTime.html
- Game : https://foundryvtt.com/api/v14/classes/foundry.Game.html
- ChatMessage : https://foundryvtt.com/api/v14/classes/foundry.documents.ChatMessage.html
- AudioHelper : https://foundryvtt.com/api/v14/classes/foundry.audio.AudioHelper.html

## 16. Définition du produit terminé

Le MJ prépare un mini-jeu en quelques clics, le lance où qu'il soit dans Foundry, un joueur s'inscrit, tout le groupe voit le défi en direct et le résultat apparaît pour tous. Le MJ ferme la session quand il le souhaite et reprend le RP. Les trois jeux offrent des défis aléatoires réalisables, un comportement cohérent et aucune conséquence mécanique extérieure au module.

**Nexus Mini Games est une animation de table numérique autonome, pas un système de résolution de JDR.**
