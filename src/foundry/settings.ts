import {
  DEFAULT_FAILURE_MESSAGE,
  DEFAULT_SUCCESS_MESSAGE,
  DEFAULT_TERMINALS,
  MODULE_ID,
  type GameConfig
} from "../domain";
import { t } from "../i18n";

declare global {
  interface SettingConfig {
    "nexus-mini-games.volume": number;
    "nexus-mini-games.autoOpen": "open" | "notify";
    "nexus-mini-games.chatMode": "public" | "gm" | "none";
    "nexus-mini-games.successMessage": string;
    "nexus-mini-games.failureMessage": string;
  }
}

/** Réglages validés par HalTorns (2026-12-09) : M1 volume, M2 ouverture, M3 chat, M4 textes. */
export function registerModuleSettings() {
  const settings = game.settings;
  if (!settings) return;
  settings.register(MODULE_ID, "volume", {
    name: t("Volume des sons"),
    hint: t(
      "Volume des sons de réussite et d'échec, en pourcentage du volume de l'interface de Foundry. 0 : muet."
    ),
    scope: "client",
    config: true,
    type: Number,
    range: { min: 0, max: 100, step: 5 },
    default: 100
  } as never);
  settings.register(MODULE_ID, "autoOpen", {
    name: t("Ouverture chez les joueurs"),
    hint: t(
      "Ouvrir directement la fenêtre du mini-jeu chez les joueurs, ou afficher une notification avec un bouton « Ouvrir »."
    ),
    scope: "world",
    config: true,
    type: String,
    choices: { open: t("Ouverture automatique"), notify: t("Notification avec un bouton") },
    default: "open"
  } as never);
  settings.register(MODULE_ID, "chatMode", {
    name: t("Résultat dans le chat"),
    hint: t("Qui voit le message de résultat d'un mini-jeu."),
    scope: "world",
    config: true,
    type: String,
    choices: { public: t("Public"), gm: t("MJ seulement"), none: t("Aucun message") },
    default: "public"
  } as never);
  settings.register(MODULE_ID, "successMessage", {
    name: t("Message de réussite par défaut"),
    hint: t("Utilisé quand un mini-jeu n'a pas de message de réussite. Vide : texte du module."),
    scope: "world",
    config: true,
    type: String,
    default: ""
  });
  settings.register(MODULE_ID, "failureMessage", {
    name: t("Message d'échec par défaut"),
    hint: t("Utilisé quand un mini-jeu n'a pas de message d'échec. Vide : texte du module."),
    scope: "world",
    config: true,
    type: String,
    default: ""
  });
}

function read<T>(key: string, fallback: T): T {
  try {
    return (game.settings?.get(MODULE_ID, key as never) as T | undefined) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Volume final : volume de l'interface Foundry × réglage du module (0 à 1). */
export const volumeFactor = () => Math.min(1, Math.max(0, read("volume", 100) / 100));
export const autoOpenMode = () => read<"open" | "notify">("autoOpen", "open");
export const chatMode = () => read<"public" | "gm" | "none">("chatMode", "public");

/** Valeur brute du réglage monde (vide : texte du module). */
export const worldSuccessMessage = () => read("successMessage", "").trim();
export const worldFailureMessage = () => read("failureMessage", "").trim();

export const defaultSuccessMessage = () =>
  read("successMessage", "").trim() || t(DEFAULT_SUCCESS_MESSAGE);
export const defaultFailureMessage = () =>
  read("failureMessage", "").trim() || t(DEFAULT_FAILURE_MESSAGE);

/** Nom du terminal affiché : saisi par le MJ, sinon le nom par défaut traduit. */
export const terminalLabel = (config: GameConfig) =>
  config.terminalName.trim() || t(DEFAULT_TERMINALS[config.type]);
