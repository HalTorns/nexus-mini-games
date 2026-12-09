import { t } from "../i18n";

let toast: HTMLElement | null = null;
let shownFor: string | null = null;

/** M2 « Notification avec un bouton » : encart discret, la fenêtre s'ouvre au clic. */
export function showInvite(sessionId: string, title: string, open: () => void) {
  if (shownFor === sessionId && toast?.isConnected) return;
  hideInvite();
  shownFor = sessionId;
  const box = document.createElement("div");
  box.className = "nexus-mini-games nmg-invite";
  box.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = t("Le MJ lance un mini-jeu : {name}", { name: title });
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t("Ouvrir");
  button.addEventListener("click", () => {
    hideInvite();
    open();
  });
  const close = document.createElement("button");
  close.type = "button";
  close.className = "nmg-invite__close";
  close.setAttribute("aria-label", t("Fermer"));
  close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
  close.addEventListener("click", hideInvite);
  box.append(text, button, close);
  document.body.append(box);
  toast = box;
}

export function hideInvite() {
  toast?.remove();
  toast = null;
}

/** Session terminée ou fermée : l'invitation n'a plus lieu d'être. */
export function forgetInvite() {
  hideInvite();
  shownFor = null;
}
