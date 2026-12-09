# Nexus Mini Games

Module Foundry V14 autonome (id `nexus-mini-games`). Spec : `docs/NEXUS_MINI_GAMES_SPEC.md`.
Décisions de cadrage (HalTorns, 2026-12-09) : module indépendant de tout autre module ou système,
français uniquement, DA Nexus, bouton flottant MJ, MJ actif Foundry = seul arbitre, solutions
lisibles en F12 acceptées (jamais affichées), toutes les propositions de la spec acceptées.

- Preuve avant commit : `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`
- `dist/` est le paquet du module ; `npm run link` crée la jonction dans `<User Data>/Data/modules`.
- Méthode : Claude code, Codex (gpt-6.2-sol medium) relit et produit les visuels (logo, illustrations).
- Recette : `tools/recette.mjs` (MJ + Joueur1 + Joueur2, monde « Mini Games - Test »).
- Quand on demande un test à HalTorns : liste de tâches précise, étape par étape.
