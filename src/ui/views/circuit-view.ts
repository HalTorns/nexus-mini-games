import { DIRECTIONS, type CircuitState } from "../../domain";
import { h } from "../dom";
import type { GameView, ViewApi } from "./view";
import { t } from "../../i18n";

const SVG = "http://www.w3.org/2000/svg";
const CELL = 60;
const svg = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

// Segment du centre vers chaque bord (N E S W), dans le repère d'une case centrée sur 0.
const SEGMENT: Record<number, [number, number]> = {
  0: [0, -CELL / 2],
  1: [CELL / 2, 0],
  2: [0, CELL / 2],
  3: [-CELL / 2, 0]
};

interface TileEls {
  group: SVGGElement;
  spinner: SVGGElement;
  angle: number;
  rotation: number;
}

/** Grille SVG : rotation animée en CSS, logique inchangée (l'état vient de l'autorité). */
export class CircuitView implements GameView<CircuitState> {
  #root!: HTMLElement;
  #svg!: SVGSVGElement;
  #tiles: TileEls[] = [];
  #terminals = new Map<string, SVGGElement>();
  #counter!: HTMLElement;
  #key = "";

  constructor(private readonly api: ViewApi) {}

  mount(root: HTMLElement): void {
    this.#root = h("div", { class: "nmg-circuit" });
    this.#counter = h("p", { class: "nmg-circuit__counter", role: "status" });
    this.#svg = svg("svg", { class: "nmg-circuit__grid", role: "group" }) as SVGSVGElement;
    this.#svg.setAttribute("aria-label", t("Grille du circuit"));
    this.#root.append(this.#counter, this.#svg);
    root.append(this.#root);
  }

  #build(state: CircuitState): void {
    this.#svg.replaceChildren();
    this.#tiles = [];
    this.#terminals.clear();
    const pad = CELL * 0.7;
    this.#svg.setAttribute(
      "viewBox",
      `${-pad} ${-pad} ${state.cols * CELL + 2 * pad} ${state.rows * CELL + 2 * pad}`
    );
    this.#svg.append(
      svg("rect", {
        class: "nmg-circuit__board",
        x: -6,
        y: -6,
        width: state.cols * CELL + 12,
        height: state.rows * CELL + 12,
        rx: 4
      })
    );
    state.tiles.forEach((tile, i) => {
      const row = Math.floor(i / state.cols);
      const col = i % state.cols;
      const group = svg("g", {
        class: "nmg-tile",
        transform: `translate(${col * CELL + CELL / 2} ${row * CELL + CELL / 2})`,
        "data-row": row,
        "data-col": col
      }) as SVGGElement;
      group.append(
        svg("rect", {
          class: "nmg-tile__bg",
          x: -CELL / 2 + 2,
          y: -CELL / 2 + 2,
          width: CELL - 4,
          height: CELL - 4,
          rx: 3
        })
      );
      const spinner = svg("g", { class: "nmg-tile__spin" }) as SVGGElement;
      for (const d of DIRECTIONS) {
        if (!(tile.portsMask & (1 << d))) continue;
        const [x, y] = SEGMENT[d]!;
        spinner.append(svg("line", { class: "nmg-tile__wire", x1: 0, y1: 0, x2: x, y2: y }));
      }
      spinner.append(svg("circle", { class: "nmg-tile__hub", r: 6 }));
      group.append(spinner);
      if (tile.locked) {
        const lock = svg("g", {
          class: "nmg-tile__lock",
          transform: `translate(${CELL / 2 - 13} ${-CELL / 2 + 13})`
        });
        lock.append(
          svg("rect", { x: -6, y: -2, width: 12, height: 9, rx: 1.5 }),
          svg("path", { d: "M -3.5 -2 V -5 A 3.5 3.5 0 0 1 3.5 -5 V -2", fill: "none" })
        );
        group.append(lock);
      }
      group.addEventListener("click", () => this.#rotate(group));
      group.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        this.#rotate(group);
      });
      this.#svg.append(group);
      this.#tiles.push({ group, spinner, angle: tile.rotation * 90, rotation: tile.rotation });
      spinner.style.transform = `rotate(${tile.rotation * 90}deg)`;
    });
    for (const term of state.terminals) {
      const [dx, dy] = SEGMENT[term.outwardPort]!;
      const cx = term.col * CELL + CELL / 2 + dx * 1.55;
      const cy = term.row * CELL + CELL / 2 + dy * 1.55;
      const g = svg("g", {
        class: `nmg-terminal nmg-terminal--${term.kind}`,
        transform: `translate(${cx} ${cy})`
      }) as SVGGElement;
      g.append(
        svg("line", { class: "nmg-terminal__link", x1: 0, y1: 0, x2: -dx * 0.55, y2: -dy * 0.55 }),
        svg("circle", { class: "nmg-terminal__dot", r: 12 })
      );
      const label = svg("text", {
        class: "nmg-terminal__label",
        "text-anchor": "middle",
        "dominant-baseline": "central"
      });
      label.textContent = term.kind === "source" ? "⚡" : "◎";
      g.append(label);
      const title = svg("title");
      title.textContent = term.kind === "source" ? t("Source") : t("Destination");
      g.append(title);
      this.#terminals.set(term.id, g);
      this.#svg.append(g);
    }
  }

  #rotate(group: SVGGElement): void {
    if (group.getAttribute("aria-disabled") === "true") return;
    void this.api.act({
      type: "rotate",
      row: Number(group.dataset.row),
      col: Number(group.dataset.col)
    });
  }

  update(state: CircuitState, interactive: boolean): void {
    // Nouveau défi (nouvelle tentative) : reconstruction ; sinon mise à jour en place.
    const key = `${state.rows}x${state.cols}:${state.terminals.map((t) => `${t.row},${t.col},${t.outwardPort}`).join(";")}:${state.tiles.map((t) => `${t.portsMask}${t.locked ? "L" : ""}`).join(",")}`;
    if (key !== this.#key || this.#tiles.length !== state.tiles.length) {
      this.#key = key;
      this.#build(state);
    }
    const powered = new Set(state.poweredTiles);
    state.tiles.forEach((tile, i) => {
      const els = this.#tiles[i]!;
      if (tile.rotation !== els.rotation) {
        // Toujours dans le sens horaire, même de 3 vers 0.
        els.angle += ((((tile.rotation - els.rotation) % 4) + 4) % 4) * 90;
        els.rotation = tile.rotation;
        els.spinner.style.transform = `rotate(${els.angle}deg)`;
      }
      els.group.classList.toggle("is-powered", powered.has(i));
      els.group.classList.toggle("is-locked", tile.locked);
      const enabled = interactive && !tile.locked;
      els.group.setAttribute("tabindex", enabled ? "0" : "-1");
      els.group.setAttribute("role", "button");
      els.group.setAttribute("aria-disabled", String(!enabled));
      els.group.setAttribute(
        "aria-label",
        `${t("Case {row}-{col}", { row: Math.floor(i / state.cols) + 1, col: (i % state.cols) + 1 })}${tile.locked ? t(", verrouillée") : ""}${powered.has(i) ? t(", alimentée") : ""}`
      );
    });
    const done = new Set(state.poweredDestinationIds);
    for (const term of state.terminals) {
      const g = this.#terminals.get(term.id);
      if (!g) continue;
      const on = term.kind === "source" ? true : done.has(term.id);
      g.classList.toggle("is-powered", on);
      const label = g.querySelector("text");
      if (label && term.kind === "destination") label.textContent = on ? "✓" : "◎";
    }
    const total = state.terminals.filter((term) => term.kind === "destination").length;
    this.#counter.textContent = t("Destinations alimentées : {done}/{total}", {
      done: done.size,
      total
    });
    this.#root.classList.toggle("is-interactive", interactive);
  }

  destroy(): void {
    this.#root?.remove();
  }
}
