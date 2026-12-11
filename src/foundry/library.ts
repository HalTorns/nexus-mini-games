import {
  MODULE_ID,
  parseLibrary,
  validateConfig,
  type GameConfig,
  type LibraryData
} from "../domain";
import { N_ } from "../i18n";

const SETTING = "library";

declare global {
  interface SettingConfig {
    "nexus-mini-games.library": Partial<Record<string, unknown>>;
  }
}

/**
 * Bibliothèque persistante dans un réglage de monde (écriture MJ, contrôlée par le serveur).
 * Lisible en console par les joueurs comme tout réglage de monde : n'y mettre aucun secret.
 * Chaque écriture relit la valeur stockée et ne touche que l'entrée visée, pour ne pas écraser
 * les modifications d'un autre MJ ; les entrées illisibles sont conservées telles quelles.
 */
export class LibraryRepository {
  readonly #listeners = new Set<() => void>();

  register(): void {
    game.settings?.register(MODULE_ID, SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: { schemaVersion: 1, games: [] },
      onChange: () => this.#listeners.forEach((listener) => listener())
    });
  }

  #read() {
    return parseLibrary(game.settings?.get(MODULE_ID, SETTING));
  }

  get library(): LibraryData {
    return this.#read().library;
  }

  get(id: string): GameConfig | null {
    return this.library.games.find((game) => game.id === id) ?? null;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async #write(change: (games: GameConfig[]) => GameConfig[]): Promise<void> {
    if (!game.user?.isGM) throw new Error(N_("Réservé au MJ."));
    const { library, invalid } = this.#read();
    const games = change(structuredClone(library.games));
    await game.settings?.set(MODULE_ID, SETTING, {
      schemaVersion: 1,
      games: [...games, ...invalid]
    } as Partial<Record<string, unknown>>);
  }

  async save(config: GameConfig): Promise<void> {
    const errors = validateConfig(config);
    if (errors.length) throw new Error(errors.join(" "));
    await this.#write((games) => {
      const i = games.findIndex(({ id }) => id === config.id);
      if (i >= 0) games[i] = structuredClone(config);
      else games.push(structuredClone(config));
      return games;
    });
  }

  async remove(id: string): Promise<void> {
    await this.#write((games) => games.filter((game) => game.id !== id));
  }
}
