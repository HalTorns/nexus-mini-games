import { bufferCodes, canSelect, nextAxis, primaryMatched, type BreachState } from "../../domain";
import { button, confirmTwice, h, icon } from "../dom";
import type { GameView, ViewApi } from "./view";
import { t } from "../../i18n";

/** Matrice de codes, buffer, objectifs et commandes Annuler / Valider. */
export class BreachView implements GameView<BreachState> {
  #root!: HTMLElement;
  #hint!: HTMLElement;
  #matrix!: HTMLElement;
  #buffer!: HTMLElement;
  #objectives!: HTMLElement;
  #undo!: HTMLButtonElement;
  #submit!: HTMLButtonElement;
  #cells: HTMLButtonElement[][] = [];
  #shape = "";

  constructor(private readonly api: ViewApi) {}

  mount(root: HTMLElement): void {
    this.#hint = h("p", { class: "nmg-breach__hint", role: "status" });
    this.#matrix = h("div", {
      class: "nmg-breach__matrix",
      role: "grid",
      "aria-label": t("Matrice de codes")
    });
    this.#buffer = h("ol", { class: "nmg-breach__buffer", "aria-label": t("Buffer") });
    this.#objectives = h("ul", { class: "nmg-breach__objectives" });
    this.#undo = button("undo", t("Annuler la dernière sélection"), "fa-solid fa-rotate-left");
    this.#submit = button("submit", t("Valider"), "fa-solid fa-check", { class: "nmg-primary" });
    this.#undo.addEventListener("click", () => void this.api.act({ type: "undo" }));
    this.#submit.addEventListener("click", (event) => {
      const target = event.currentTarget as HTMLButtonElement;
      // Valider sans l'objectif principal = échec de tentative : confirmation en deux temps.
      if (
        target.dataset.risky === "true" &&
        !confirmTwice(target, t("Objectif principal absent : confirmer ?"))
      )
        return;
      void this.api.act({ type: "submit" });
    });
    this.#root = h(
      "div",
      { class: "nmg-breach" },
      h("div", { class: "nmg-breach__main" }, this.#hint, this.#matrix),
      h(
        "aside",
        { class: "nmg-breach__side" },
        h("h3", { text: t("Buffer") }),
        this.#buffer,
        h("h3", { text: t("Objectifs") }),
        this.#objectives,
        h("div", { class: "nmg-breach__actions" }, this.#undo, this.#submit)
      )
    );
    root.append(this.#root);
  }

  #build(state: BreachState): void {
    this.#matrix.replaceChildren();
    this.#cells = state.matrix.map((row, r) => {
      const line = h("div", { class: "nmg-breach__row", role: "row" });
      const cells = row.map((code, c) => {
        const cell = h("button", {
          type: "button",
          class: "nmg-breach__cell",
          role: "gridcell",
          text: code
        });
        cell.addEventListener(
          "click",
          () => void this.api.act({ type: "select", cell: { row: r, col: c } })
        );
        line.append(cell);
        return cell;
      });
      this.#matrix.append(line);
      return cells;
    });
    this.#matrix.style.setProperty("--nmg-cols", String(state.matrix[0]?.length ?? 1));
  }

  update(state: BreachState, interactive: boolean): void {
    const shape =
      state.matrix.map((row) => row.join("")).join("|") +
      state.objectives.map((o) => o.codes.join()).join("|");
    if (shape !== this.#shape) {
      this.#shape = shape;
      this.#build(state);
    }
    const { axis, index } = nextAxis(state.path);
    const full = state.path.length >= state.bufferSize;
    state.matrix.forEach((row, r) =>
      row.forEach((code, c) => {
        const cell = this.#cells[r]![c]!;
        const order = state.path.findIndex((p) => p.row === r && p.col === c);
        const used = order >= 0;
        const onAxis = !full && !state.submitted && (axis === "row" ? r === index : c === index);
        const selectable = canSelect(state, { row: r, col: c });
        cell.classList.toggle("is-used", used);
        cell.classList.toggle("is-axis", onAxis);
        cell.classList.toggle("is-selectable", selectable);
        cell.disabled = !interactive || !selectable;
        cell.setAttribute(
          "aria-label",
          `${code}, ${t("ligne {row}, colonne {col}", { row: r + 1, col: c + 1 })}${used ? `, ${t("sélection {n}", { n: order + 1 })}` : ""}${selectable ? t(", sélectionnable") : ""}`
        );
      })
    );
    this.#hint.textContent = state.submitted
      ? t("Séquence transmise.")
      : full
        ? t("Buffer plein : annulez ou validez.")
        : axis === "row"
          ? t("Sélectionnez dans la ligne {n}", { n: index + 1 })
          : t("Sélectionnez dans la colonne {n}", { n: index + 1 });
    const codes = bufferCodes(state);
    this.#buffer.replaceChildren(
      ...Array.from({ length: state.bufferSize }, (_, i) =>
        h("li", { class: codes[i] ? "is-filled" : "", text: codes[i] ?? "··" })
      )
    );
    this.#objectives.replaceChildren(
      ...state.objectives.map((o, i) => {
        const done = state.matchedObjectiveIds.includes(o.id);
        return h(
          "li",
          { class: `${o.required ? "is-required" : "is-optional"}${done ? " is-done" : ""}` },
          icon(done ? "fa-solid fa-circle-check" : "fa-regular fa-circle"),
          h("span", {
            class: "nmg-breach__label",
            text: o.required ? t("Principal") : t("Secondaire {n}", { n: i })
          }),
          h("span", { class: "nmg-breach__codes", text: o.codes.join(" ") }),
          h("span", { class: "nmg-sr", text: done ? t("atteint") : t("non atteint") })
        );
      })
    );
    const primary = primaryMatched(state);
    this.#undo.disabled = !interactive || state.path.length === 0 || state.submitted;
    this.#submit.disabled = !interactive || state.submitted;
    this.#submit.dataset.risky = String(!primary);
    this.#root.classList.toggle("is-ready", primary && !state.submitted);
    this.#root.classList.toggle("is-interactive", interactive);
    this.#root.classList.toggle("is-active", !state.submitted && !full);
  }

  destroy(): void {
    this.#root?.remove();
  }
}
