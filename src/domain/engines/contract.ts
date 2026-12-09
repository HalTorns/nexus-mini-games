import type { RandomSource } from "../random";

export type Outcome = "ongoing" | "success" | "failure";

/** Résultat d'une action moteur. `rejected` : action invalide, état inchangé. */
export interface EngineStep<S> {
  state: S;
  outcome: Outcome;
  rejected?: boolean;
}

export interface GameEngine<C, S, A> {
  validateConfig(config: C): string[];
  generate(config: C, rng: RandomSource): S;
  parseAction(raw: unknown): A | null;
  applyAction(state: S, action: A): EngineStep<S>;
  /** Objectifs secondaires atteints (affichés dans le résultat). */
  optionalObjectives(state: S): string[];
}
