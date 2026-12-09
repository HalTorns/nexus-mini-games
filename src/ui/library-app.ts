import {
  DIFFICULTY_LABELS,
  duplicateConfig,
  TYPE_ICONS,
  TYPE_LABELS,
  validateConfig,
  type GameConfig
} from "../domain";
import type { LibraryRepository } from "../foundry/library";
import { DomApplication } from "./dom-application";
import { button, confirmTwice, h, icon, iconButton, notifyError } from "./dom";

export interface LibraryActions {
  repo: LibraryRepository;
  edit(id: string | null): void;
  preview(config: GameConfig): void;
  launch(config: GameConfig): Promise<void>;
  openSession(): void;
  sessionOpen(): boolean;
  previewOpen(): boolean;
}

/** Menu « Mini-jeux » du MJ : liste simple des configurations et actions. */
export class LibraryApp extends DomApplication {
  static override DEFAULT_OPTIONS = {
    id: "nmg-library",
    classes: ["nexus-mini-games", "nmg-library"],
    window: { title: "Mini-jeux", icon: "fa-solid fa-gamepad", resizable: true },
    position: { width: 900, height: 520 }
  };

  #list!: HTMLElement;
  #session!: HTMLButtonElement;

  constructor(private readonly actions: LibraryActions) {
    super({});
  }

  protected build(content: HTMLElement): void {
    const create = button("create", "Nouveau mini-jeu", "fa-solid fa-plus", {
      class: "nmg-primary"
    });
    create.addEventListener("click", () => this.actions.edit(null));
    this.#session = button("session", "Session en cours", "fa-solid fa-display");
    this.#session.addEventListener("click", () => this.actions.openSession());
    this.#list = h("div", { class: "nmg-library__list", role: "table", "aria-label": "Mini-jeux" });
    content.append(
      h(
        "div",
        { class: "nmg-shell" },
        h("div", { class: "nmg-toolbar" }, create, this.#session),
        h(
          "div",
          { class: "nmg-library__head", role: "row" },
          ...["Nom", "Type", "Difficulté", "Durée", "Tentatives", ""].map((t) =>
            h("span", { role: "columnheader", text: t })
          )
        ),
        this.#list
      )
    );
  }

  protected update(): void {
    const games = this.actions.repo.library.games;
    const busy = this.actions.sessionOpen();
    const previewing = this.actions.previewOpen();
    this.#session.hidden = !busy;
    if (!games.length) {
      this.#list.replaceChildren(
        h("p", {
          class: "nmg-empty",
          text: "Aucun mini-jeu. Créez-en un avec « Nouveau mini-jeu »."
        })
      );
      return;
    }
    this.#list.replaceChildren(...games.map((g) => this.#row(g, busy, previewing)));
  }

  #row(config: GameConfig, busy: boolean, previewing: boolean): HTMLElement {
    const valid = validateConfig(config).length === 0;
    const edit = iconButton("edit", "fa-solid fa-pen", "Modifier");
    edit.addEventListener("click", () => this.actions.edit(config.id));
    const copy = iconButton("duplicate", "fa-solid fa-copy", "Dupliquer");
    copy.addEventListener(
      "click",
      () =>
        void this.actions.repo
          .save(duplicateConfig(config, foundry.utils.randomID()))
          .catch(notifyError)
    );
    const remove = iconButton("delete", "fa-solid fa-trash", "Supprimer", {
      class: "nmg-icon-button nmg-danger-outline"
    });
    remove.addEventListener("click", (event) => {
      if (!confirmTwice(event.currentTarget as HTMLElement, "Confirmer la suppression")) return;
      void this.actions.repo.remove(config.id).catch(notifyError);
    });
    const preview = iconButton(
      "preview",
      "fa-solid fa-eye",
      busy ? "Prévisualisation indisponible pendant une session publique" : "Prévisualiser"
    );
    preview.disabled = busy || !valid;
    preview.addEventListener("click", () => this.actions.preview(config));
    const launch = button("launch", "Lancer", "fa-solid fa-play", { class: "nmg-primary" });
    launch.disabled = busy || previewing || !valid;
    if (busy) launch.dataset.tooltip = "Une session est déjà ouverte";
    launch.addEventListener("click", async () => {
      launch.disabled = true;
      await this.actions.launch(config);
      this.refresh();
    });
    return h(
      "div",
      { class: "nmg-library__row", role: "row" },
      h(
        "span",
        { class: "nmg-library__name", role: "cell" },
        h("strong", { text: config.name }),
        valid ? null : h("small", { class: "nmg-danger-text", text: "Configuration invalide" })
      ),
      h("span", { role: "cell" }, icon(TYPE_ICONS[config.type]), ` ${TYPE_LABELS[config.type]}`),
      h("span", { role: "cell", text: DIFFICULTY_LABELS[config.difficulty] }),
      h("span", {
        role: "cell",
        text: config.timer.enabled ? `${config.timer.durationSec} s` : "Sans limite"
      }),
      h("span", { role: "cell", text: String(config.maxAttempts) }),
      h(
        "span",
        { class: "nmg-library__actions", role: "cell" },
        edit,
        copy,
        remove,
        preview,
        launch
      )
    );
  }
}
