import { GenerationError, int, pick, shuffle, type RandomSource } from "../random";
import type { EngineStep } from "./contract";

/** Directions N E S W ; le bit `1 << d` d'un masque indique un port ouvert vers `d`. */
export type Direction = 0 | 1 | 2 | 3;
export const DIRECTIONS: readonly Direction[] = [0, 1, 2, 3];
const DR = [-1, 0, 1, 0] as const;
const DC = [0, 1, 0, -1] as const;
export const opposite = (d: Direction) => ((d + 2) % 4) as Direction;

export interface CircuitConfig {
  rows: number;
  cols: number;
  sourceCount: number;
  destinationCount: number;
  lockedCount: number;
}

export interface CircuitTile {
  /** Forme canonique (plus petit masque parmi ses rotations) : ne révèle pas l'orientation solution. */
  portsMask: number;
  /** Quarts de tour horaires appliqués à la forme canonique (0–3). */
  rotation: 0 | 1 | 2 | 3;
  locked: boolean;
}

export interface CircuitTerminal {
  id: string;
  row: number;
  col: number;
  outwardPort: Direction;
  kind: "source" | "destination";
}

export interface CircuitState {
  rows: number;
  cols: number;
  tiles: CircuitTile[];
  terminals: CircuitTerminal[];
  poweredTiles: number[];
  poweredDestinationIds: string[];
  rotations: number;
}

export type CircuitAction = { type: "rotate"; row: number; col: number };

/** Rotation horaire d'un masque N E S W de `turns` quarts de tour. */
export function rotateMask(mask: number, turns: number): number {
  const t = ((turns % 4) + 4) % 4;
  return ((mask << t) | (mask >> (4 - t))) & 0xf;
}

export const tileMask = (tile: CircuitTile) => rotateMask(tile.portsMask, tile.rotation);

function canonical(mask: number): { portsMask: number; offset: 0 | 1 | 2 | 3 } {
  let best = { portsMask: mask, offset: 0 as 0 | 1 | 2 | 3 };
  for (const t of [1, 2, 3] as const) {
    const m = rotateMask(mask, 4 - t);
    if (m < best.portsMask) best = { portsMask: m, offset: t };
  }
  // rotateMask(portsMask, offset) === mask
  return best;
}

/** Rotations réellement distinctes d'une forme (1 pour la croix, 2 pour la ligne, 4 sinon). */
export function distinctRotations(mask: number): number {
  for (const t of [1, 2]) if (rotateMask(mask, t) === mask) return t;
  return 4;
}

const index = (state: { cols: number }, row: number, col: number) => row * state.cols + col;

/** Parcours multisource : connexions réciproques uniquement, boucles ignorées via `visited`. */
export function computePower(state: Pick<CircuitState, "rows" | "cols" | "tiles" | "terminals">): {
  poweredTiles: number[];
  poweredDestinationIds: string[];
} {
  const visited = new Set<number>();
  const queue: number[] = [];
  for (const t of state.terminals) {
    if (t.kind !== "source") continue;
    const i = index(state, t.row, t.col);
    const tile = state.tiles[i];
    if (tile && tileMask(tile) & (1 << t.outwardPort) && !visited.has(i)) {
      visited.add(i);
      queue.push(i);
    }
  }
  while (queue.length) {
    const i = queue.shift()!;
    const row = Math.floor(i / state.cols);
    const col = i % state.cols;
    const mask = tileMask(state.tiles[i]!);
    for (const d of DIRECTIONS) {
      if (!(mask & (1 << d))) continue;
      const r = row + DR[d];
      const c = col + DC[d];
      if (r < 0 || c < 0 || r >= state.rows || c >= state.cols) continue;
      const j = index(state, r, c);
      if (visited.has(j)) continue;
      if (!(tileMask(state.tiles[j]!) & (1 << opposite(d)))) continue;
      visited.add(j);
      queue.push(j);
    }
  }
  const poweredDestinationIds = state.terminals
    .filter((t) => {
      if (t.kind !== "destination") return false;
      const i = index(state, t.row, t.col);
      return visited.has(i) && (tileMask(state.tiles[i]!) & (1 << t.outwardPort)) !== 0;
    })
    .map(({ id }) => id);
  return { poweredTiles: [...visited].sort((a, b) => a - b), poweredDestinationIds };
}

const destinationCount = (state: CircuitState) =>
  state.terminals.filter((t) => t.kind === "destination").length;

export function circuitOutcome(state: CircuitState): "ongoing" | "success" {
  return state.poweredDestinationIds.length === destinationCount(state) ? "success" : "ongoing";
}

export function validateCircuitConfig(c: CircuitConfig): string[] {
  const errors: string[] = [];
  const inRange = (v: number, min: number, max: number) =>
    Number.isInteger(v) && v >= min && v <= max;
  if (!inRange(c.rows, 3, 10) || !inRange(c.cols, 3, 10))
    errors.push("La grille doit faire entre 3 et 10 cases de côté.");
  if (!inRange(c.sourceCount, 1, 4)) errors.push("Entre 1 et 4 sources.");
  if (!inRange(c.destinationCount, 1, 6)) errors.push("Entre 1 et 6 destinations.");
  if (!inRange(c.lockedCount, 0, 10)) errors.push("Entre 0 et 10 pièces verrouillées.");
  if (errors.length) return errors;
  if (c.lockedCount >= c.rows * c.cols)
    errors.push("Il faut moins de pièces verrouillées que de cases.");
  // Une case de coin porte deux ports de bordure ; on garde de la marge pour mélanger.
  if (c.sourceCount + c.destinationCount > c.rows + c.cols)
    errors.push("Trop de sources et de destinations pour la bordure de cette grille.");
  return errors;
}

interface Port {
  row: number;
  col: number;
  dir: Direction;
}

function borderPorts(rows: number, cols: number): Port[] {
  const ports: Port[] = [];
  for (let c = 0; c < cols; c++) {
    ports.push({ row: 0, col: c, dir: 0 }, { row: rows - 1, col: c, dir: 2 });
  }
  for (let r = 0; r < rows; r++) {
    ports.push({ row: r, col: 0, dir: 3 }, { row: r, col: cols - 1, dir: 1 });
  }
  return ports;
}

/** Arbre couvrant aléatoire (parcours en profondeur randomisé) : parent de chaque case. */
function spanningTree(rng: RandomSource, rows: number, cols: number, root: number): Int32Array {
  const parent = new Int32Array(rows * cols).fill(-2);
  parent[root] = -1;
  const stack = [root];
  while (stack.length) {
    const i = stack[stack.length - 1]!;
    const r = Math.floor(i / cols);
    const c = i % cols;
    const next = shuffle(rng, DIRECTIONS)
      .map((d) => ({ r: r + DR[d], c: c + DC[d] }))
      .filter(({ r: nr, c: nc }) => nr >= 0 && nc >= 0 && nr < rows && nc < cols)
      .map(({ r: nr, c: nc }) => nr * cols + nc)
      .find((j) => parent[j] === -2);
    if (next === undefined) stack.pop();
    else {
      parent[next] = i;
      stack.push(next);
    }
  }
  return parent;
}

function edgeDirection(cols: number, from: number, to: number): Direction {
  if (to === from - cols) return 0;
  if (to === from + 1) return 1;
  if (to === from + cols) return 2;
  return 3;
}

const DISTRACTORS = [0b0101, 0b0011, 0b0111, 0b1111, 0b0011, 0b0111];
const MAX_TRIES = 200;

/**
 * Génère une grille réalisable : chemins témoins source → destinations dans un arbre couvrant,
 * vérifiés avec le même parcours que le moteur, puis verrous et mélange. Le témoin n'est pas
 * conservé dans l'état renvoyé (les formes sont canonisées).
 */
export function generateCircuit(config: CircuitConfig, rng: RandomSource): CircuitState {
  return generateCircuitWithWitness(config, rng).state;
}

/** Variante de test : renvoie aussi les rotations témoins (jamais transmises aux clients). */
export function generateCircuitWithWitness(
  config: CircuitConfig,
  rng: RandomSource
): { state: CircuitState; witness: (0 | 1 | 2 | 3)[] } {
  const errors = validateCircuitConfig(config);
  if (errors.length) throw new GenerationError(errors.join(" "));
  const { rows, cols } = config;
  const cells = rows * cols;
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    // 1. Ports de bordure distincts, au plus un terminal par case.
    const used = new Set<number>();
    const ports: Port[] = [];
    for (const port of shuffle(rng, borderPorts(rows, cols))) {
      const i = port.row * cols + port.col;
      if (used.has(i)) continue;
      used.add(i);
      ports.push(port);
      if (ports.length === config.sourceCount + config.destinationCount) break;
    }
    if (ports.length < config.sourceCount + config.destinationCount) continue;
    const sources = ports.slice(0, config.sourceCount);
    const destinations = ports.slice(config.sourceCount);

    // 2. Chemins de chaque destination vers une source dans un arbre couvrant aléatoire.
    const masks = new Array<number>(cells).fill(0);
    const sourceRoot = pick(rng, sources);
    const parent = spanningTree(rng, rows, cols, sourceRoot.row * cols + sourceRoot.col);
    const onPath = new Set<number>();
    for (const dest of destinations) {
      let i = dest.row * cols + dest.col;
      onPath.add(i);
      while (parent[i]! >= 0) {
        const p = parent[i]!;
        masks[i]! |= 1 << edgeDirection(cols, i, p);
        masks[p]! |= 1 << edgeDirection(cols, p, i);
        onPath.add(p);
        i = p;
      }
    }
    // 3. Ports extérieurs et pièces distractrices.
    for (const p of [...sources, ...destinations]) masks[p.row * cols + p.col]! |= 1 << p.dir;
    for (let i = 0; i < cells; i++) {
      if (!onPath.has(i) && masks[i] === 0)
        masks[i] = rotateMask(pick(rng, DISTRACTORS), int(rng, 0, 3));
    }
    const terminals: CircuitTerminal[] = [
      ...sources.map((p, n) => ({
        id: `s${n + 1}`,
        row: p.row,
        col: p.col,
        outwardPort: p.dir,
        kind: "source" as const
      })),
      ...destinations.map((p, n) => ({
        id: `d${n + 1}`,
        row: p.row,
        col: p.col,
        outwardPort: p.dir,
        kind: "destination" as const
      }))
    ];
    const solved: CircuitTile[] = masks.map((mask) => {
      const { portsMask, offset } = canonical(mask);
      return { portsMask, rotation: offset, locked: false };
    });
    // 4. Vérification de la solution témoin avec le parcours du moteur.
    const witness = computePower({ rows, cols, tiles: solved, terminals });
    if (witness.poweredDestinationIds.length !== destinations.length) continue;

    // 5. Verrous dans l'orientation solution, mélange des pièces libres.
    const lockable = shuffle(
      rng,
      solved.map((_, i) => i).filter((i) => distinctRotations(solved[i]!.portsMask) > 1)
    );
    const locked = new Set(lockable.slice(0, config.lockedCount));
    if (locked.size < config.lockedCount) {
      const rest = shuffle(
        rng,
        solved.map((_, i) => i).filter((i) => !locked.has(i))
      );
      for (const i of rest.slice(0, config.lockedCount - locked.size)) locked.add(i);
    }
    const tiles = solved.map((tile, i) => {
      if (locked.has(i)) return { ...tile, locked: true };
      const distinct = distinctRotations(tile.portsMask);
      const turn = distinct > 1 ? int(rng, 1, distinct - 1) : 0;
      return { ...tile, rotation: ((tile.rotation + turn) % 4) as 0 | 1 | 2 | 3 };
    });
    const power = computePower({ rows, cols, tiles, terminals });
    // 6. Jamais déjà gagné au départ.
    if (power.poweredDestinationIds.length === destinations.length) continue;
    return {
      state: { rows, cols, tiles, terminals, ...power, rotations: 0 },
      witness: solved.map(({ rotation }) => rotation)
    };
  }
  throw new GenerationError("Impossible de générer une grille valide avec ces paramètres.");
}

export function validateCircuitAction(state: CircuitState, action: CircuitAction): boolean {
  if (action.type !== "rotate") return false;
  const { row, col } = action;
  if (!Number.isInteger(row) || !Number.isInteger(col)) return false;
  if (row < 0 || col < 0 || row >= state.rows || col >= state.cols) return false;
  return !state.tiles[index(state, row, col)]!.locked;
}

export function applyCircuitAction(
  state: CircuitState,
  action: CircuitAction
): EngineStep<CircuitState> {
  if (!validateCircuitAction(state, action)) return { state, outcome: "ongoing", rejected: true };
  const i = index(state, action.row, action.col);
  const tiles = state.tiles.map((tile, j) =>
    j === i ? { ...tile, rotation: ((tile.rotation + 1) % 4) as 0 | 1 | 2 | 3 } : tile
  );
  const next: CircuitState = {
    ...state,
    tiles,
    ...computePower({ ...state, tiles }),
    rotations: state.rotations + 1
  };
  return { state: next, outcome: circuitOutcome(next) };
}
