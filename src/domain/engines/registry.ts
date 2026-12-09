import type { GameType } from "../constants";
import type { ParamsByType } from "../config";
import { isRecord } from "../config";
import type { RandomSource } from "../random";
import {
  applyBreachAction,
  breachOptionalObjectives,
  generateBreach,
  validateBreachConfig,
  type BreachAction,
  type BreachState
} from "./breach";
import {
  applyCircuitAction,
  generateCircuit,
  validateCircuitConfig,
  type CircuitAction,
  type CircuitState
} from "./circuit";
import type { GameEngine } from "./contract";
import {
  applySignalAction,
  generateSignal,
  validateSignalConfig,
  type SignalAction,
  type SignalState,
  type Wave
} from "./signal";

export interface BoardByType {
  "circuit-routing": CircuitState;
  "data-breach": BreachState;
  "signal-sync": SignalState;
}

export interface ActionByType {
  "circuit-routing": CircuitAction;
  "data-breach": BreachAction;
  "signal-sync": SignalAction;
}

const int = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export const ENGINES: {
  [T in GameType]: GameEngine<ParamsByType[T], BoardByType[T], ActionByType[T]>;
} = {
  "circuit-routing": {
    validateConfig: validateCircuitConfig,
    generate: generateCircuit,
    parseAction(raw) {
      if (!isRecord(raw) || raw.type !== "rotate" || !int(raw.row) || !int(raw.col)) return null;
      return { type: "rotate", row: raw.row, col: raw.col };
    },
    applyAction: applyCircuitAction,
    optionalObjectives: () => []
  },
  "data-breach": {
    validateConfig: validateBreachConfig,
    generate: generateBreach,
    parseAction(raw) {
      if (!isRecord(raw)) return null;
      if (raw.type === "undo" || raw.type === "submit") return { type: raw.type };
      if (raw.type !== "select" || !isRecord(raw.cell)) return null;
      const { row, col } = raw.cell;
      return int(row) && int(col) ? { type: "select", cell: { row, col } } : null;
    },
    applyAction: applyBreachAction,
    optionalObjectives: breachOptionalObjectives
  },
  "signal-sync": {
    validateConfig: validateSignalConfig,
    generate: generateSignal,
    parseAction(raw) {
      if (isRecord(raw) && raw.type === "submit") return { type: "submit" };
      if (!isRecord(raw) || raw.type !== "set-wave" || !isRecord(raw.wave)) return null;
      const wave: Partial<Wave> = {};
      for (const key of ["frequency", "amplitude", "phase"] as const) {
        const v = raw.wave[key];
        if (v === undefined) continue;
        if (!int(v)) return null;
        wave[key] = v;
      }
      return Object.keys(wave).length ? { type: "set-wave", wave } : null;
    },
    applyAction: applySignalAction,
    optionalObjectives: () => []
  }
};

/** Accès générique au moteur d'un type (les unions corrélées restent typées à l'appel). */
export function engineFor(type: GameType): GameEngine<unknown, unknown, unknown> {
  return ENGINES[type] as unknown as GameEngine<unknown, unknown, unknown>;
}

export function generateBoard(type: GameType, params: unknown, rng: RandomSource): unknown {
  return engineFor(type).generate(params, rng);
}
