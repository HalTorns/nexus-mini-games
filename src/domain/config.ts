import {
  DEFAULT_TERMINALS,
  DIFFICULTIES,
  GAME_TYPES,
  LIMITS,
  type Difficulty,
  type GameType,
  type PresetDifficulty
} from "./constants";
import type { BreachConfig } from "./engines/breach";
import { validateBreachConfig } from "./engines/breach";
import type { CircuitConfig } from "./engines/circuit";
import { validateCircuitConfig } from "./engines/circuit";
import type { SignalConfig } from "./engines/signal";
import { validateSignalConfig } from "./engines/signal";

export type TimerConfig = { enabled: false } | { enabled: true; durationSec: number };

export interface CommonConfig {
  id: string;
  schemaVersion: 1;
  name: string;
  terminalName: string;
  difficulty: Difficulty;
  timer: TimerConfig;
  maxAttempts: number;
  successMessage: string;
  failureMessage: string;
}

export interface ParamsByType {
  "circuit-routing": CircuitConfig;
  "data-breach": BreachConfig;
  "signal-sync": SignalConfig;
}

export type GameConfig = CommonConfig &
  (
    | { type: "circuit-routing"; params: CircuitConfig }
    | { type: "data-breach"; params: BreachConfig }
    | { type: "signal-sync"; params: SignalConfig }
  );

export interface LibraryData {
  schemaVersion: 1;
  games: GameConfig[];
}

interface Preset<P> {
  params: P;
  durationSec: number;
}

export const PRESETS: { [T in GameType]: Record<PresetDifficulty, Preset<ParamsByType[T]>> } = {
  "circuit-routing": {
    easy: {
      params: { rows: 4, cols: 4, sourceCount: 1, destinationCount: 1, lockedCount: 0 },
      durationSec: 90
    },
    normal: {
      params: { rows: 5, cols: 5, sourceCount: 1, destinationCount: 2, lockedCount: 2 },
      durationSec: 60
    },
    hard: {
      params: { rows: 6, cols: 6, sourceCount: 1, destinationCount: 3, lockedCount: 4 },
      durationSec: 45
    },
    extreme: {
      params: { rows: 7, cols: 7, sourceCount: 2, destinationCount: 4, lockedCount: 6 },
      durationSec: 30
    }
  },
  "data-breach": {
    easy: {
      params: { rows: 4, cols: 4, sequenceLength: 3, bufferSize: 4, optionalObjectiveCount: 0 },
      durationSec: 90
    },
    normal: {
      params: { rows: 5, cols: 5, sequenceLength: 4, bufferSize: 6, optionalObjectiveCount: 1 },
      durationSec: 60
    },
    hard: {
      params: { rows: 6, cols: 6, sequenceLength: 5, bufferSize: 8, optionalObjectiveCount: 1 },
      durationSec: 45
    },
    extreme: {
      params: { rows: 7, cols: 7, sequenceLength: 6, bufferSize: 10, optionalObjectiveCount: 2 },
      durationSec: 30
    }
  },
  "signal-sync": {
    easy: { params: { requiredAccuracyPct: 90 }, durationSec: 90 },
    normal: { params: { requiredAccuracyPct: 95 }, durationSec: 60 },
    hard: { params: { requiredAccuracyPct: 97 }, durationSec: 40 },
    extreme: { params: { requiredAccuracyPct: 99 }, durationSec: 25 }
  }
};

export function presetParams<T extends GameType>(type: T, difficulty: PresetDifficulty) {
  return structuredClone(PRESETS[type][difficulty].params) as ParamsByType[T];
}

export function presetDuration(type: GameType, difficulty: PresetDifficulty): number {
  return PRESETS[type][difficulty].durationSec;
}

/** Difficulté correspondant exactement aux paramètres, sinon « custom ». */
export function matchPreset(type: GameType, params: object): PresetDifficulty | null {
  const key = JSON.stringify(params, Object.keys(params).sort());
  for (const d of ["easy", "normal", "hard", "extreme"] as const) {
    const p = PRESETS[type][d].params as object;
    if (JSON.stringify(p, Object.keys(p).sort()) === key) return d;
  }
  return null;
}

export function newConfig(
  id: string,
  type: GameType = "circuit-routing",
  name = "Nouveau mini-jeu"
): GameConfig {
  return {
    id,
    schemaVersion: 1,
    name,
    terminalName: "",
    difficulty: "normal",
    timer: { enabled: false },
    maxAttempts: 1,
    successMessage: "",
    failureMessage: "",
    type,
    params: presetParams(type, "normal")
  } as unknown as GameConfig;
}

export const terminalName = (config: GameConfig) =>
  config.terminalName.trim() || DEFAULT_TERMINALS[config.type];

export function validateParams(config: GameConfig): string[] {
  switch (config.type) {
    case "circuit-routing":
      return validateCircuitConfig(config.params);
    case "data-breach":
      return validateBreachConfig(config.params);
    case "signal-sync":
      return validateSignalConfig(config.params);
  }
}

export function validateConfig(config: GameConfig): string[] {
  const errors: string[] = [];
  if (!config.name.trim()) errors.push("Le nom est obligatoire.");
  if (config.name.length > LIMITS.nameLength) errors.push("Nom trop long.");
  if (config.terminalName.length > LIMITS.nameLength) errors.push("Nom du terminal trop long.");
  for (const message of [config.successMessage, config.failureMessage])
    if (message.length > LIMITS.messageLength) errors.push("Message trop long.");
  const [minA, maxA] = LIMITS.attempts;
  if (
    !Number.isInteger(config.maxAttempts) ||
    config.maxAttempts < minA ||
    config.maxAttempts > maxA
  )
    errors.push(`Entre ${minA} et ${maxA} tentatives.`);
  if (config.timer.enabled) {
    const [min, max] = LIMITS.durationSec;
    const d = config.timer.durationSec;
    if (!Number.isInteger(d) || d < min || d > max)
      errors.push(`Durée entre ${min} et ${max} secondes.`);
  }
  return [...errors, ...validateParams(config)];
}

// ---------------------------------------------------------------------------------------------
// Validation à l'exécution du JSON stocké ou reçu par le réseau.

export class ValidationError extends Error {}

type Rec = Record<string, unknown>;
export const isRecord = (v: unknown): v is Rec =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, field: string, max = 400): string => {
  if (typeof v !== "string" || v.length > max) throw new ValidationError(field);
  return v;
};
const integer = (v: unknown, field: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new ValidationError(field);
  return v;
};
export const isId = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);

const PARAM_KEYS: { [T in GameType]: (keyof ParamsByType[T])[] } = {
  "circuit-routing": ["rows", "cols", "sourceCount", "destinationCount", "lockedCount"],
  "data-breach": ["rows", "cols", "sequenceLength", "bufferSize", "optionalObjectiveCount"],
  "signal-sync": ["requiredAccuracyPct"]
};

/** Analyse une configuration (forme seulement ; les règles sont dans `validateConfig`). */
export function parseConfig(raw: unknown): GameConfig {
  if (!isRecord(raw)) throw new ValidationError("configuration");
  if (!isId(raw.id)) throw new ValidationError("id");
  const type = raw.type as GameType;
  if (!GAME_TYPES.includes(type)) throw new ValidationError("type");
  const difficulty = raw.difficulty as Difficulty;
  if (!DIFFICULTIES.includes(difficulty)) throw new ValidationError("difficulté");
  if (!isRecord(raw.timer)) throw new ValidationError("chronomètre");
  const timer: TimerConfig =
    raw.timer.enabled === true
      ? { enabled: true, durationSec: integer(raw.timer.durationSec, "durée") }
      : { enabled: false };
  if (!isRecord(raw.params)) throw new ValidationError("paramètres");
  const params: Rec = {};
  for (const key of PARAM_KEYS[type] as string[]) params[key] = integer(raw.params[key], key);
  return {
    id: raw.id,
    schemaVersion: 1,
    name: str(raw.name, "nom"),
    terminalName: str(raw.terminalName ?? "", "terminal"),
    difficulty,
    timer,
    maxAttempts: integer(raw.maxAttempts, "tentatives"),
    successMessage: str(raw.successMessage ?? "", "message de réussite", 1000),
    failureMessage: str(raw.failureMessage ?? "", "message d'échec", 1000),
    type,
    params
  } as unknown as GameConfig;
}

/**
 * Lecture de la bibliothèque, non destructive : les entrées illisibles sont écartées de l'interface
 * mais renvoyées dans `invalid` pour être réécrites telles quelles.
 */
export function parseLibrary(raw: unknown): { library: LibraryData; invalid: unknown[] } {
  const games: GameConfig[] = [];
  const invalid: unknown[] = [];
  const list = isRecord(raw) && Array.isArray(raw.games) ? raw.games : [];
  for (const entry of list) {
    try {
      const config = parseConfig(entry);
      if (!games.some(({ id }) => id === config.id)) games.push(config);
      else invalid.push(entry);
    } catch {
      invalid.push(entry);
    }
  }
  return { library: { schemaVersion: 1, games }, invalid };
}

export function duplicateConfig(config: GameConfig, id: string, suffix = "(copie)"): GameConfig {
  const copy = structuredClone(config);
  copy.id = id;
  copy.name = `${config.name} ${suffix}`.slice(0, LIMITS.nameLength);
  return copy;
}
