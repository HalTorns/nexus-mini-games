import { GenerationError, pick, shuffle, type RandomSource } from "../random";
import type { EngineStep, Outcome } from "./contract";

export interface BreachConfig {
  rows: number;
  cols: number;
  sequenceLength: number;
  bufferSize: number;
  optionalObjectiveCount: number;
}

export interface Cell {
  row: number;
  col: number;
}

export interface BreachObjective {
  id: string;
  codes: string[];
  required: boolean;
}

export interface BreachState {
  matrix: string[][];
  bufferSize: number;
  path: Cell[];
  objectives: BreachObjective[];
  matchedObjectiveIds: string[];
  submitted: boolean;
}

export type BreachAction = { type: "select"; cell: Cell } | { type: "undo" } | { type: "submit" };

export const CODES = ["1C", "3F", "55", "7A", "9B", "A7", "BD", "C2", "E9", "FF"] as const;

/** Contrainte de la prochaine sélection : première ligne, puis alternance colonne / ligne. */
export function nextAxis(path: readonly Cell[]): { axis: "row" | "col"; index: number } {
  if (path.length === 0) return { axis: "row", index: 0 };
  const last = path[path.length - 1]!;
  return path.length % 2 === 1
    ? { axis: "col", index: last.col }
    : { axis: "row", index: last.row };
}

export const bufferCodes = (state: Pick<BreachState, "matrix" | "path">) =>
  state.path.map(({ row, col }) => state.matrix[row]![col]!);

function contains(buffer: readonly string[], codes: readonly string[]): boolean {
  for (let i = 0; i + codes.length <= buffer.length; i++)
    if (codes.every((code, k) => buffer[i + k] === code)) return true;
  return false;
}

export function matchObjectives(state: Pick<BreachState, "matrix" | "path" | "objectives">) {
  const buffer = bufferCodes(state);
  return state.objectives.filter((o) => contains(buffer, o.codes)).map(({ id }) => id);
}

export function canSelect(state: BreachState, cell: Cell): boolean {
  if (state.submitted || state.path.length >= state.bufferSize) return false;
  const rows = state.matrix.length;
  const cols = state.matrix[0]?.length ?? 0;
  const { row, col } = cell;
  if (!Number.isInteger(row) || !Number.isInteger(col)) return false;
  if (row < 0 || col < 0 || row >= rows || col >= cols) return false;
  if (state.path.some((p) => p.row === row && p.col === col)) return false;
  const { axis, index } = nextAxis(state.path);
  return axis === "row" ? row === index : col === index;
}

export const primaryMatched = (state: BreachState) =>
  state.objectives.some((o) => o.required && state.matchedObjectiveIds.includes(o.id));

export function validateBreachConfig(c: BreachConfig): string[] {
  const errors: string[] = [];
  const inRange = (v: number, min: number, max: number) =>
    Number.isInteger(v) && v >= min && v <= max;
  if (!inRange(c.rows, 3, 10) || !inRange(c.cols, 3, 10))
    errors.push("La matrice doit faire entre 3 et 10 cases de côté.");
  if (!inRange(c.sequenceLength, 2, 8)) errors.push("Séquences de 2 à 8 codes.");
  if (!inRange(c.bufferSize, 2, 15)) errors.push("Buffer de 2 à 15 codes.");
  if (!inRange(c.optionalObjectiveCount, 0, 3)) errors.push("Entre 0 et 3 objectifs secondaires.");
  if (errors.length) return errors;
  if (c.bufferSize > c.rows * c.cols) errors.push("Le buffer dépasse le nombre de cases.");
  if (c.sequenceLength > c.bufferSize)
    errors.push("Les séquences sont plus longues que le buffer.");
  // Tous les objectifs doivent tenir ensemble dans le buffer (fenêtres distinctes du chemin témoin).
  else if (c.bufferSize - c.sequenceLength + 1 < 1 + c.optionalObjectiveCount)
    errors.push("Buffer trop court pour réaliser tous les objectifs en une tentative.");
  return errors;
}

/** Chemin témoin aléatoire respectant l'alternance, par recherche en profondeur bornée. */
function witnessPath(rng: RandomSource, rows: number, cols: number, length: number) {
  let budget = 5000;
  const path: Cell[] = [];
  const used = new Set<number>();
  const extend = (): boolean => {
    if (path.length === length) return true;
    if (--budget < 0) return false;
    const { axis, index } = nextAxis(path);
    const candidates =
      axis === "row"
        ? Array.from({ length: cols }, (_, col) => ({ row: index, col }))
        : Array.from({ length: rows }, (_, row) => ({ row, col: index }));
    for (const cell of shuffle(rng, candidates)) {
      const key = cell.row * cols + cell.col;
      if (used.has(key)) continue;
      used.add(key);
      path.push(cell);
      if (extend()) return true;
      path.pop();
      used.delete(key);
    }
    return false;
  };
  return extend() ? path : null;
}

const MAX_TRIES = 200;

/**
 * Génère une matrice dont un chemin témoin réalise l'objectif principal et tous les secondaires
 * dans la même tentative (fenêtres distinctes et qui peuvent se chevaucher). Le témoin n'est pas
 * conservé dans l'état renvoyé.
 */
export function generateBreach(config: BreachConfig, rng: RandomSource): BreachState {
  const errors = validateBreachConfig(config);
  if (errors.length) throw new GenerationError(errors.join(" "));
  const { rows, cols, sequenceLength: len, bufferSize } = config;
  const count = 1 + config.optionalObjectiveCount;
  // Témoin de la taille du buffer, puis repli sur le plus court qui loge tous les objectifs (§7.4).
  const shortest = Math.min(bufferSize, len + count - 1);
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const length = attempt < MAX_TRIES / 2 ? bufferSize : shortest;
    const path = witnessPath(rng, rows, cols, length);
    if (!path) continue;
    const buffer = path.map(() => pick(rng, CODES));
    const starts = shuffle(
      rng,
      Array.from({ length: length - len + 1 }, (_, i) => i)
    ).slice(0, count);
    const sequences = starts.map((s) => buffer.slice(s, s + len));
    const keys = new Set(sequences.map((s) => s.join(" ")));
    if (keys.size !== count) continue;
    const matrix = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => pick(rng, CODES) as string)
    );
    path.forEach(({ row, col }, i) => (matrix[row]![col] = buffer[i]!));
    const objectives = sequences.map((codes, i) => ({
      id: i === 0 ? "primary" : `optional-${i}`,
      codes,
      required: i === 0
    }));
    const state: BreachState = {
      matrix,
      bufferSize,
      path: [],
      objectives,
      matchedObjectiveIds: [],
      submitted: false
    };
    // Vérification indépendante du témoin : règles de sélection et objectifs atteints.
    let check = state;
    for (const cell of path) {
      if (!canSelect(check, cell)) break;
      check = { ...check, path: [...check.path, cell] };
    }
    if (check.path.length !== path.length) continue;
    if (matchObjectives(check).length !== count) continue;
    return state;
  }
  throw new GenerationError("Impossible de générer une matrice valide avec ces paramètres.");
}

export function applyBreachAction(
  state: BreachState,
  action: BreachAction
): EngineStep<BreachState> {
  const reject = { state, outcome: "ongoing" as Outcome, rejected: true };
  if (state.submitted) return reject;
  if (action.type === "submit") {
    const next = { ...state, submitted: true };
    return { state: next, outcome: primaryMatched(next) ? "success" : "failure" };
  }
  let path: Cell[];
  if (action.type === "undo") {
    if (state.path.length === 0) return reject;
    path = state.path.slice(0, -1);
  } else {
    if (!canSelect(state, action.cell)) return reject;
    path = [...state.path, { row: action.cell.row, col: action.cell.col }];
  }
  const next = { ...state, path };
  return {
    state: { ...next, matchedObjectiveIds: matchObjectives(next) },
    outcome: "ongoing"
  };
}

export const breachOptionalObjectives = (state: BreachState) =>
  state.objectives
    .filter((o) => !o.required && state.matchedObjectiveIds.includes(o.id))
    .map((o) => o.codes.join(" "));
