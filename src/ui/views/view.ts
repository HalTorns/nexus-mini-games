/** Contrat des vues de jeu : montées une fois, mises à jour en place à chaque snapshot. */
export interface ViewApi {
  /** Envoie une action moteur pour la tentative en cours. */
  act(action: unknown): Promise<boolean>;
}

export interface GameView<S> {
  mount(root: HTMLElement): void;
  update(state: S, interactive: boolean): void;
  destroy(): void;
}
