import { MODULE_ID } from "../domain";
import { t } from "../i18n";
import { notifyError } from "./dom";
import { fabSizePx, fabVisible } from "./fab-settings";

type Position = { left: number; top: number };
type Positions = Partial<Record<string, Position>>;
const SETTING = "buttonPosition";
const DRAG_THRESHOLD = 4;

declare global {
  interface SettingConfig {
    "nexus-mini-games.buttonPosition": Positions;
  }
}

export function registerButtonPosition() {
  game.settings?.register(MODULE_ID, SETTING, {
    scope: "client",
    config: false,
    type: Object,
    default: {}
  });
}

let current: { button: HTMLButtonElement; update: (active: boolean) => void } | null = null;
let lastActive = false;
let lastOpen: (() => void) | null = null;

/** Réglages « Afficher » / « Taille » : reconstruit le bouton. */
export function refreshFloatingButton() {
  current?.button.remove();
  current = null;
  if (!lastOpen || !fabVisible()) return;
  current = createButton(lastOpen);
  current.update(lastActive);
}

/** « Réinitialiser la position » : oublie la position mémorisée et replace le bouton. */
export function resetFloatingButton() {
  const userId = game.user?.id;
  if (userId && game.settings) {
    const positions = { ...game.settings.get(MODULE_ID, SETTING) };
    delete positions[userId];
    void game.settings.set(MODULE_ID, SETTING, positions).then(refreshFloatingButton, notifyError);
  } else refreshFloatingButton();
}

/** Bouton flottant du MJ (déplaçable, position mémorisée par client), comme les autres modules Nexus. */
export function mountFloatingButton(open: () => void) {
  lastOpen = open;
  refreshFloatingButton();
  return (active: boolean) => {
    lastActive = active;
    current?.update(active);
  };
}

function createButton(open: () => void) {
  const userId = game.user?.id;
  const button = document.createElement("button");
  const size = fabSizePx();
  button.style.width = `${size}px`;
  button.style.height = `${size}px`;
  button.type = "button";
  button.className = "nexus-mini-games nmg-fab";
  const logo = document.createElement("img");
  logo.src = `modules/${MODULE_ID}/assets/logo.webp`;
  logo.alt = "";
  logo.draggable = false;
  const fallback = document.createElement("i");
  fallback.className = "fa-solid fa-gamepad";
  fallback.setAttribute("aria-hidden", "true");
  logo.addEventListener("error", () => logo.replaceWith(fallback), { once: true });
  button.append(logo);
  const label = t("Mini-jeux");
  button.setAttribute("aria-label", label);
  button.dataset.tooltip = label;
  document.body.append(button);

  const stored = userId ? game.settings?.get(MODULE_ID, SETTING)?.[userId] : undefined;
  // Défaut : à droite de la barre de macros, après les boutons de Ship Command et Galactic Nav.
  const hotbar = document.querySelector("#hotbar")?.getBoundingClientRect();
  let position =
    stored && stored.left >= 0 && stored.top >= 0
      ? stored
      : hotbar
        ? { left: hotbar.right + 176, top: hotbar.bottom - size }
        : { left: 176, top: 16 };

  const place = ({ left, top }: Position) => {
    position = {
      left: Math.max(0, Math.min(left, window.innerWidth - button.offsetWidth)),
      top: Math.max(0, Math.min(top, window.innerHeight - button.offsetHeight))
    };
    button.style.left = `${position.left}px`;
    button.style.top = `${position.top}px`;
  };
  place(position);
  const onResize = () =>
    button.isConnected ? place(position) : window.removeEventListener("resize", onResize);
  window.addEventListener("resize", onResize);

  let drag: { id: number; x: number; y: number; start: Position; moved: boolean } | null = null;
  let suppressClick = false;
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    suppressClick = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: position,
      moved: false
    };
    button.setPointerCapture(event.pointerId);
  });
  const move = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.moved ||= Math.hypot(dx, dy) >= DRAG_THRESHOLD;
    if (drag.moved) place({ left: drag.start.left + dx, top: drag.start.top + dy });
  };
  button.addEventListener("pointermove", move);
  button.addEventListener("pointerup", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    move(event);
    suppressClick = drag.moved;
    drag = null;
    if (suppressClick && userId && game.settings) {
      const positions = { ...game.settings.get(MODULE_ID, SETTING), [userId]: position };
      void game.settings.set(MODULE_ID, SETTING, positions).catch(notifyError);
    }
  });
  const cancel = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    place(drag.start);
    drag = null;
  };
  button.addEventListener("pointercancel", cancel);
  button.addEventListener("lostpointercapture", cancel);
  button.addEventListener("click", (event) => {
    if (event.detail === 0 || !suppressClick) open();
    suppressClick = false;
  });

  const update = (active: boolean) => {
    button.classList.toggle("is-alert", active);
    const text = active ? t("Mini-jeux (session en cours)") : label;
    button.setAttribute("aria-label", text);
    button.dataset.tooltip = text;
  };
  return { button, update };
}
