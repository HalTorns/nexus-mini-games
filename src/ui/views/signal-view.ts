import { formatAccuracy, WAVE_RANGES, type SignalState, type Wave } from "../../domain";
import { button, h } from "../dom";
import type { GameView, ViewApi } from "./view";
import { t } from "../../i18n";

const SVG = "http://www.w3.org/2000/svg";
const W = 600;
const H = 240;
const SEND_INTERVAL_MS = 66; // ~15 Hz

function wavePath(wave: Wave): string {
  const points: string[] = [];
  const f = wave.frequency / 10;
  const phase = (wave.phase * Math.PI) / 180;
  const scale = (H / 2 - 12) / 80;
  for (let i = 0; i <= 300; i++) {
    const t = i / 300;
    const y = H / 2 - wave.amplitude * scale * Math.sin(2 * Math.PI * f * t + phase);
    points.push(`${i === 0 ? "M" : "L"}${(t * W).toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}

const LABELS: Record<keyof Wave, { label: string; unit: string; format: (v: number) => string }> = {
  frequency: {
    label: t("Fréquence"),
    unit: "Hz",
    format: (v) => (v / 10).toFixed(1).replace(".", ",")
  },
  amplitude: { label: t("Amplitude"), unit: "mV", format: (v) => String(v) },
  phase: { label: t("Phase"), unit: "°", format: (v) => String(v) }
};

/**
 * Oscilloscope : référence orange pointillée, signal du participant turquoise. Les sliders
 * envoient au plus ~15 messages/s et toujours la valeur finale ; l'affichage local suit la souris.
 */
export class SignalView implements GameView<SignalState> {
  #root!: HTMLElement;
  #target!: SVGPathElement;
  #player!: SVGPathElement;
  #score!: HTMLElement;
  #bar!: HTMLElement;
  #threshold!: HTMLElement;
  #submit!: HTMLButtonElement;
  #waiting!: HTMLElement;
  #inputs = new Map<keyof Wave, { input: HTMLInputElement; value: HTMLElement }>();
  #local: Wave | null = null;
  #dirty: Partial<Wave> = {};
  #dragging = false;
  #lastSent = 0;
  #pending: ReturnType<typeof setTimeout> | null = null;
  #targetKey = "";

  constructor(private readonly api: ViewApi) {}

  mount(root: HTMLElement): void {
    const scope = document.createElementNS(SVG, "svg");
    scope.setAttribute("viewBox", `0 0 ${W} ${H}`);
    scope.setAttribute("class", "nmg-signal__scope");
    scope.setAttribute("role", "img");
    scope.setAttribute("aria-label", t("Oscilloscope : signal de référence et signal réglé"));
    for (let x = 0; x <= W; x += W / 10) scope.append(this.#line(x, 0, x, H));
    for (let y = 0; y <= H; y += H / 6) scope.append(this.#line(0, y, W, y));
    const axis = this.#line(0, H / 2, W, H / 2);
    axis.setAttribute("class", "nmg-signal__axis");
    scope.append(axis);
    this.#target = document.createElementNS(SVG, "path");
    this.#target.setAttribute("class", "nmg-signal__target");
    this.#player = document.createElementNS(SVG, "path");
    this.#player.setAttribute("class", "nmg-signal__player");
    scope.append(this.#target, this.#player);

    this.#score = h("strong", { class: "nmg-signal__value" });
    this.#bar = h("div", { class: "nmg-signal__fill" });
    this.#threshold = h("div", { class: "nmg-signal__threshold" });
    const sliders = h("div", { class: "nmg-signal__sliders" });
    for (const key of ["frequency", "amplitude", "phase"] as const) {
      const range = WAVE_RANGES[key];
      const id = `nmg-${key}-${foundry.utils.randomID()}`;
      const input = h("input", {
        type: "range",
        id,
        min: range.min,
        max: range.max,
        step: range.step
      });
      const value = h("output", { for: id, class: "nmg-signal__num" });
      input.addEventListener("pointerdown", () => (this.#dragging = true));
      input.addEventListener("input", () => this.#onInput(key, false));
      input.addEventListener("change", () => this.#onInput(key, true));
      sliders.append(
        h(
          "label",
          { class: "nmg-signal__slider", for: id },
          h("span", { text: LABELS[key].label }),
          input,
          h("span", {}, value, ` ${LABELS[key].unit}`)
        )
      );
      this.#inputs.set(key, { input, value });
    }
    this.#submit = button("submit", t("Valider la synchronisation"), "fa-solid fa-check", {
      class: "nmg-primary nmg-signal__submit"
    });
    this.#submit.addEventListener("click", () => void this.api.act({ type: "submit" }));
    this.#waiting = h("p", {
      class: "nmg-signal__waiting",
      text: t("Signal synchronisé : en attente de validation")
    });
    this.#root = h(
      "div",
      { class: "nmg-signal" },
      scope,
      h(
        "div",
        { class: "nmg-signal__legend" },
        h("span", { class: "nmg-signal__key nmg-signal__key--target", text: t("Référence") }),
        h("span", { class: "nmg-signal__key nmg-signal__key--player", text: t("Signal réglé") })
      ),
      h(
        "div",
        { class: "nmg-signal__meter" },
        h("span", { text: t("Correspondance") }),
        this.#score,
        h("div", { class: "nmg-signal__bar", "aria-hidden": "true" }, this.#bar, this.#threshold)
      ),
      sliders,
      h("div", { class: "nmg-signal__validate" }, this.#waiting, this.#submit)
    );
    root.append(this.#root);
  }

  #line(x1: number, y1: number, x2: number, y2: number) {
    const l = document.createElementNS(SVG, "line");
    l.setAttribute("x1", String(x1));
    l.setAttribute("y1", String(y1));
    l.setAttribute("x2", String(x2));
    l.setAttribute("y2", String(y2));
    l.setAttribute("class", "nmg-signal__grid");
    return l;
  }

  #readInputs(): Wave {
    const read = (k: keyof Wave) => Number(this.#inputs.get(k)!.input.value);
    return { frequency: read("frequency"), amplitude: read("amplitude"), phase: read("phase") };
  }

  #onInput(key: keyof Wave, final: boolean): void {
    const wave = this.#readInputs();
    this.#local = wave;
    this.#dirty[key] = wave[key];
    this.#inputs.get(key)!.value.textContent = LABELS[key].format(wave[key]);
    this.#player.setAttribute("d", wavePath(wave));
    if (final) this.#dragging = false;
    this.#schedule(final);
  }

  /** Coalescence : envoi immédiat si l'intervalle est écoulé, sinon la dernière valeur part ensuite. */
  #schedule(final: boolean): void {
    const wait = SEND_INTERVAL_MS - (Date.now() - this.#lastSent);
    if (final || wait <= 0) {
      if (this.#pending) clearTimeout(this.#pending);
      this.#pending = null;
      this.#send();
    } else
      this.#pending ??= setTimeout(() => {
        this.#pending = null;
        this.#send();
      }, wait);
  }

  #send(): void {
    if (!Object.keys(this.#dirty).length) return;
    this.#lastSent = Date.now();
    const wave = this.#dirty;
    this.#dirty = {};
    void this.api.act({ type: "set-wave", wave });
  }

  update(state: SignalState, interactive: boolean): void {
    const key = JSON.stringify(state.target);
    if (key !== this.#targetKey) {
      // Nouvelle cible (nouvelle tentative) : on repart de l'état de l'autorité.
      this.#targetKey = key;
      this.#local = null;
      this.#dirty = {};
      this.#dragging = false;
      this.#target.setAttribute("d", wavePath(state.target));
    }
    const shown = this.#dragging && this.#local ? this.#local : state.player;
    if (!this.#dragging) this.#local = null;
    for (const [k, { input, value }] of this.#inputs) {
      if (!this.#dragging) input.value = String(shown[k]);
      value.textContent = LABELS[k].format(shown[k]);
      input.disabled = !interactive;
    }
    this.#player.setAttribute("d", wavePath(shown));
    this.#score.textContent = `${formatAccuracy(state.accuracy)} % / ${state.requiredAccuracyPct} %`;
    this.#bar.style.width = `${state.accuracy / 100}%`;
    this.#threshold.style.left = `${state.requiredAccuracyPct}%`;
    const synced = state.accuracy >= state.requiredAccuracyPct * 100;
    this.#root.classList.toggle("is-synced", synced);
    // interactive = participant et partie en cours ; les autres ne voient que l'attente.
    this.#submit.hidden = !synced || !interactive;
    this.#submit.disabled = !interactive;
    this.#waiting.hidden = !synced || interactive;
  }

  destroy(): void {
    if (this.#pending) clearTimeout(this.#pending);
    this.#root?.remove();
  }
}
