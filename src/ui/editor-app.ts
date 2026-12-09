import {
  DEFAULT_TERMINALS,
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  engineFor,
  GAME_TYPES,
  LIMITS,
  matchPreset,
  newConfig,
  presetDuration,
  presetParams,
  TYPE_LABELS,
  validateConfig,
  type Difficulty,
  type GameConfig,
  type GameType,
  type PresetDifficulty
} from "../domain";
import type { LibraryRepository } from "../foundry/library";
import { cryptoRandom } from "../services/session-service";
import { DomApplication } from "./dom-application";
import { button, h, notifyError } from "./dom";
import { defaultFailureMessage, defaultSuccessMessage } from "../foundry/settings";
import { t } from "../i18n";

/** Erreurs de validation du domaine (en français) : traduites à l'affichage. */
function errorText(error: string): string {
  const attempts = /^Entre (\d+) et (\d+) tentatives\.$/.exec(error);
  if (attempts)
    return t("Entre {min} et {max} tentatives.", { min: attempts[1]!, max: attempts[2]! });
  const duration = /^Durée entre (\d+) et (\d+) secondes\.$/.exec(error);
  if (duration)
    return t("Durée entre {min} et {max} secondes.", { min: duration[1]!, max: duration[2]! });
  return t(error);
}

type ParamField = { key: string; label: string; min: number; max: number };

const PARAM_FIELDS: Record<GameType, ParamField[]> = {
  "circuit-routing": [
    { key: "rows", label: "Lignes", min: 3, max: 10 },
    { key: "cols", label: "Colonnes", min: 3, max: 10 },
    { key: "sourceCount", label: "Sources", min: 1, max: 4 },
    { key: "destinationCount", label: "Destinations", min: 1, max: 6 },
    { key: "lockedCount", label: "Pièces verrouillées", min: 0, max: 10 }
  ],
  "data-breach": [
    { key: "rows", label: "Lignes", min: 3, max: 10 },
    { key: "cols", label: "Colonnes", min: 3, max: 10 },
    { key: "sequenceLength", label: "Longueur des séquences", min: 2, max: 8 },
    { key: "bufferSize", label: "Taille du buffer", min: 2, max: 15 },
    { key: "optionalObjectiveCount", label: "Objectifs secondaires", min: 0, max: 3 }
  ],
  "signal-sync": [
    { key: "requiredAccuracyPct", label: "Correspondance requise (%)", min: 80, max: 100 }
  ]
};

/** Éditeur d'une configuration : préréglages, paramètres avancés, validation avant sauvegarde. */
export class EditorApp extends DomApplication {
  static override DEFAULT_OPTIONS = {
    classes: ["nexus-mini-games", "nmg-editor"],
    window: { title: "Mini-jeu", icon: "fa-solid fa-pen-to-square", resizable: true },
    position: { width: 560, height: 720 }
  };

  #draft: GameConfig;
  /** Dernier préréglage choisi, pour « Restaurer le préréglage ». */
  #base: PresetDifficulty;
  #form!: HTMLFormElement;
  #params!: HTMLElement;
  #errors!: HTMLElement;
  #restore!: HTMLButtonElement;
  #duration!: HTMLElement;

  constructor(
    private readonly repo: LibraryRepository,
    config: GameConfig | null
  ) {
    super({ id: `nmg-editor-${config?.id ?? "new"}-${foundry.utils.randomID(4)}` } as never);
    this.#draft = config
      ? structuredClone(config)
      : newConfig(foundry.utils.randomID(), "circuit-routing", t("Nouveau mini-jeu"));
    this.#base = this.#draft.difficulty === "custom" ? "normal" : this.#draft.difficulty;
  }

  get configId(): string {
    return this.#draft.id;
  }

  override get title(): string {
    return this.repo.get(this.#draft.id)
      ? t("Modifier : {name}", { name: this.#draft.name })
      : t("Nouveau mini-jeu");
  }

  protected build(content: HTMLElement): void {
    const d = this.#draft;
    const text = (
      name: string,
      label: string,
      value: string,
      placeholder = "",
      max: number = LIMITS.nameLength
    ) =>
      h(
        "label",
        { class: "nmg-field" },
        h("span", { text: label }),
        h("input", { type: "text", name, value, placeholder, maxlength: max })
      );
    const area = (name: string, label: string, value: string, placeholder: string) => {
      const box = h("textarea", { name, placeholder, maxlength: LIMITS.messageLength, rows: 2 });
      box.value = value;
      return h("label", { class: "nmg-field" }, h("span", { text: label }), box);
    };
    const select = (name: string, label: string, options: [string, string][], value: string) => {
      const s = h("select", { name });
      for (const [v, l] of options)
        s.append(h("option", { value: v, text: l, selected: v === value }));
      return h("label", { class: "nmg-field" }, h("span", { text: label }), s);
    };
    const number = (name: string, label: string, value: number, min: number, max: number) =>
      h(
        "label",
        { class: "nmg-field nmg-field--number" },
        h("span", { text: label }),
        h("input", { type: "number", name, value, min, max, step: 1 })
      );

    this.#params = h("fieldset", { class: "nmg-params" });
    this.#errors = h("ul", { class: "nmg-errors", role: "alert" });
    this.#restore = button(
      "restore",
      t("Restaurer le préréglage"),
      "fa-solid fa-arrow-rotate-left"
    );
    this.#restore.addEventListener("click", () => this.#applyPreset(this.#base));
    const timer = h("input", { type: "checkbox", name: "timerEnabled", checked: d.timer.enabled });
    this.#duration = number(
      "durationSec",
      t("Durée (secondes)"),
      d.timer.enabled ? d.timer.durationSec : presetDuration(d.type, this.#base),
      LIMITS.durationSec[0],
      LIMITS.durationSec[1]
    );
    const save = button("save", t("Enregistrer"), "fa-solid fa-floppy-disk", {
      class: "nmg-primary",
      type: "submit"
    });
    const cancel = button("cancel", t("Annuler"), "fa-solid fa-xmark");
    cancel.addEventListener("click", () => void this.close());

    this.#form = h(
      "form",
      { class: "nmg-shell nmg-form", autocomplete: "off" },
      text("name", `${t("Nom")} *`, d.name),
      select(
        "type",
        t("Type"),
        GAME_TYPES.map((ty) => [ty, t(TYPE_LABELS[ty])]),
        d.type
      ),
      text("terminalName", t("Nom du terminal"), d.terminalName, t(DEFAULT_TERMINALS[d.type])),
      h(
        "div",
        { class: "nmg-form__row" },
        select(
          "difficulty",
          t("Difficulté"),
          DIFFICULTIES.map((x) => [x, t(DIFFICULTY_LABELS[x])]),
          d.difficulty
        ),
        this.#restore
      ),
      h(
        "div",
        { class: "nmg-form__row" },
        h(
          "label",
          { class: "nmg-field nmg-field--check" },
          timer,
          h("span", { text: t("Chronomètre") })
        ),
        this.#duration,
        number(
          "maxAttempts",
          t("Tentatives"),
          d.maxAttempts,
          LIMITS.attempts[0],
          LIMITS.attempts[1]
        )
      ),
      area("successMessage", t("Message de réussite"), d.successMessage, defaultSuccessMessage()),
      area("failureMessage", t("Message d'échec"), d.failureMessage, defaultFailureMessage()),
      h("h3", { text: t("Paramètres avancés") }),
      this.#params,
      this.#errors,
      h("div", { class: "nmg-toolbar nmg-toolbar--end" }, cancel, save)
    );
    this.#form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#save();
    });
    this.#form.addEventListener("input", (event) => this.#onInput(event.target as HTMLElement));
    this.#form.addEventListener("change", (event) => this.#onChange(event.target as HTMLElement));
    content.append(this.#form);
    this.#renderParams();
  }

  protected update(): void {
    this.#refreshState();
  }

  #renderParams(): void {
    const d = this.#draft;
    const params = d.params as unknown as Record<string, number>;
    this.#params.replaceChildren(
      ...PARAM_FIELDS[d.type].map((f) =>
        h(
          "label",
          { class: "nmg-field nmg-field--number" },
          h("span", { text: `${t(f.label)} (${f.min}–${f.max})` }),
          h("input", {
            type: "number",
            name: `param.${f.key}`,
            value: params[f.key],
            min: f.min,
            max: f.max,
            step: 1
          })
        )
      )
    );
  }

  #readInt(name: string): number {
    const el = this.#form.elements.namedItem(name) as HTMLInputElement | null;
    return el ? Number(el.value) : NaN;
  }

  #onInput(target: HTMLElement): void {
    const name = (target as HTMLInputElement).name;
    if (!name) return;
    const d = this.#draft;
    const value = (target as HTMLInputElement).value;
    if (
      name === "name" ||
      name === "terminalName" ||
      name === "successMessage" ||
      name === "failureMessage"
    )
      (d as unknown as Record<string, string>)[name] = value;
    else if (name.startsWith("param.")) {
      (d.params as unknown as Record<string, number>)[name.slice(6)] = Number(value);
      this.#matchPreset();
    } else if (name === "durationSec" && d.timer.enabled) {
      d.timer = { enabled: true, durationSec: Number(value) };
      this.#matchPreset();
    } else if (name === "maxAttempts") d.maxAttempts = Number(value);
    this.#refreshState();
  }

  /** Une modification manuelle (paramètres ou durée active) indique « Personnalisé ». */
  #matchPreset(): void {
    const d = this.#draft;
    const preset = matchPreset(d.type, d.params);
    d.difficulty =
      preset && (!d.timer.enabled || d.timer.durationSec === presetDuration(d.type, preset))
        ? preset
        : "custom";
    this.#setSelect("difficulty", d.difficulty);
  }

  async #onChange(target: HTMLElement): Promise<void> {
    const name = (target as HTMLInputElement).name;
    const d = this.#draft;
    if (name === "difficulty") {
      const value = (target as HTMLSelectElement).value as Difficulty;
      if (value === "custom") d.difficulty = "custom";
      else this.#applyPreset(value);
    } else if (name === "timerEnabled") {
      const on = (target as HTMLInputElement).checked;
      d.timer = on
        ? {
            enabled: true,
            durationSec: this.#readInt("durationSec") || presetDuration(d.type, this.#base)
          }
        : { enabled: false };
    } else if (name === "type") {
      const type = (target as HTMLSelectElement).value as GameType;
      if (type === d.type) return;
      if (d.difficulty === "custom") {
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: t("Changer de type") },
          content: t(
            "<p>Les paramètres avancés personnalisés seront réinitialisés. Continuer ?</p>"
          ),
          rejectClose: false
        } as never);
        if (!ok) return this.#setSelect("type", d.type);
      }
      // Changement de type : champs communs conservés, paramètres spécifiques réinitialisés.
      Object.assign(d, { type, params: presetParams(type, this.#base) });
      d.difficulty = this.#base;
      this.#setSelect("difficulty", d.difficulty);
      const terminal = this.#form.elements.namedItem("terminalName") as HTMLInputElement;
      terminal.placeholder = t(DEFAULT_TERMINALS[type]);
      this.#renderParams();
    }
    this.#refreshState();
  }

  #applyPreset(difficulty: PresetDifficulty): void {
    const d = this.#draft;
    this.#base = difficulty;
    d.difficulty = difficulty;
    d.params = presetParams(d.type, difficulty) as never;
    const duration = presetDuration(d.type, difficulty);
    if (d.timer.enabled) d.timer = { enabled: true, durationSec: duration };
    (this.#form.elements.namedItem("durationSec") as HTMLInputElement).value = String(duration);
    this.#setSelect("difficulty", difficulty);
    this.#renderParams();
    this.#refreshState();
  }

  #setSelect(name: string, value: string): void {
    const el = this.#form.elements.namedItem(name) as HTMLSelectElement | null;
    if (el) el.value = value;
  }

  #refreshState(): void {
    if (!this.#form) return;
    const d = this.#draft;
    this.#duration.hidden = !d.timer.enabled;
    this.#restore.disabled = d.difficulty === this.#base;
    this.#restore.textContent = "";
    this.#restore.append(
      h("i", { class: "fa-solid fa-arrow-rotate-left", "aria-hidden": "true" }),
      t("Restaurer : {difficulty}", { difficulty: t(DIFFICULTY_LABELS[this.#base]) })
    );
    const errors = validateConfig(d);
    this.#errors.replaceChildren(...errors.map((e) => h("li", { text: errorText(e) })));
    const save = this.#form.querySelector<HTMLButtonElement>('[data-action="save"]');
    if (save) save.disabled = errors.length > 0;
  }

  async #save(): Promise<void> {
    const errors = validateConfig(this.#draft);
    if (errors.length) return this.#refreshState();
    try {
      // Faisabilité réelle : un essai de génération avec ces paramètres.
      engineFor(this.#draft.type).generate(this.#draft.params, cryptoRandom);
    } catch (error) {
      this.#errors.replaceChildren(
        h("li", {
          text: error instanceof Error ? t(error.message) : t("Paramètres irréalisables.")
        })
      );
      return;
    }
    try {
      await this.repo.save(this.#draft);
      ui.notifications?.info(t("Mini-jeu « {name} » enregistré.", { name: this.#draft.name }));
      await this.close();
    } catch (error) {
      notifyError(error);
    }
  }
}
