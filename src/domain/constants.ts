export const MODULE_ID = "nexus-mini-games";
export const PROTOCOL_VERSION = 1;

export const GAME_TYPES = ["circuit-routing", "data-breach", "signal-sync"] as const;
export type GameType = (typeof GAME_TYPES)[number];

export const DIFFICULTIES = ["easy", "normal", "hard", "extreme", "custom"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export type PresetDifficulty = Exclude<Difficulty, "custom">;
export const PRESET_DIFFICULTIES: readonly PresetDifficulty[] = [
  "easy",
  "normal",
  "hard",
  "extreme"
];

export const TYPE_LABELS: Record<GameType, string> = {
  "circuit-routing": "Dérivation électrique",
  "data-breach": "Décryptage de données",
  "signal-sync": "Synchronisation de signal"
};

export const TYPE_ICONS: Record<GameType, string> = {
  "circuit-routing": "fa-solid fa-bolt",
  "data-breach": "fa-solid fa-table-cells",
  "signal-sync": "fa-solid fa-wave-square"
};

export const DEFAULT_TERMINALS: Record<GameType, string> = {
  "circuit-routing": "Console d'alimentation",
  "data-breach": "Terminal de données",
  "signal-sync": "Module de communication"
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Facile",
  normal: "Normal",
  hard: "Difficile",
  extreme: "Extrême",
  custom: "Personnalisé"
};

export const DEFAULT_SUCCESS_MESSAGE = "Accès accordé. Le terminal répond.";
export const DEFAULT_FAILURE_MESSAGE = "Accès refusé. Le terminal se verrouille.";

export const LIMITS = {
  durationSec: [5, 600],
  attempts: [1, 10],
  nameLength: 80,
  messageLength: 300,
  timeStepSec: 10,
  retryDelayMs: 1500
} as const;
