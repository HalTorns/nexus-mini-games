import { tr } from "../i18n";
type Attrs = Record<string, string | number | boolean | undefined | null>;
type Child = Node | string | null | undefined | false;

/** Création DOM sans innerHTML : tout texte fourni par le MJ est inséré comme texte. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = String(value);
    else if (key === "text") el.textContent = String(value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  for (const child of children) if (child) el.append(child);
  return el;
}

export const icon = (className: string) => h("i", { class: className, "aria-hidden": "true" });

export function iconButton(action: string, className: string, label: string, attrs: Attrs = {}) {
  return h(
    "button",
    {
      type: "button",
      class: "nmg-icon-button",
      "data-action": action,
      "aria-label": label,
      "data-tooltip": label,
      ...attrs
    },
    icon(className)
  );
}

export function button(action: string, label: string, iconClass?: string, attrs: Attrs = {}) {
  return h(
    "button",
    { type: "button", "data-action": action, ...attrs },
    iconClass ? icon(iconClass) : null,
    label
  );
}

export function notifyError(error: unknown) {
  // Messages du domaine ou du MJ (en français) : traduits à l’affichage.
  ui.notifications?.error(tr(error instanceof Error ? error.message : String(error)));
}

/** Clic en deux temps pour confirmer une suppression (comme Ship Command). */
export function confirmTwice(target: HTMLElement, label: string): boolean {
  if (target.dataset.confirming === "true") return true;
  const i = target.querySelector("i");
  const previousLabel = target.getAttribute("aria-label") ?? "";
  const previousIcon = i?.className ?? "";
  target.dataset.confirming = "true";
  target.classList.add("nmg-danger");
  target.setAttribute("aria-label", label);
  target.dataset.tooltip = label;
  if (i) i.className = "fa-solid fa-check";
  const reset = () => {
    delete target.dataset.confirming;
    target.classList.remove("nmg-danger");
    target.setAttribute("aria-label", previousLabel);
    target.dataset.tooltip = previousLabel;
    if (i) i.className = previousIcon;
  };
  target.addEventListener("blur", reset, { once: true });
  setTimeout(() => target.isConnected && document.activeElement !== target && reset(), 4000);
  return false;
}
