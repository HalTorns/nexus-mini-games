import { describe, expect, it } from "vitest";
import {
  applyCircuitAction,
  computePower,
  distinctRotations,
  generateCircuit,
  generateCircuitWithWitness,
  PRESETS,
  rotateMask,
  seeded,
  tileMask,
  validateCircuitConfig,
  type CircuitState,
  type CircuitTile
} from "../../src/domain";

const N = 1,
  E = 2,
  S = 4,
  W = 8;
const tile = (mask: number, locked = false): CircuitTile => ({
  portsMask: mask,
  rotation: 0,
  locked
});

/** Grille 1×3 : source à l'ouest de (0,0), destination à l'est de (0,2). */
function line(masks: number[]): CircuitState {
  const tiles = masks.map((m) => tile(m));
  const terminals = [
    { id: "s1", row: 0, col: 0, outwardPort: 3 as const, kind: "source" as const },
    {
      id: "d1",
      row: 0,
      col: masks.length - 1,
      outwardPort: 1 as const,
      kind: "destination" as const
    }
  ];
  return {
    rows: 1,
    cols: masks.length,
    tiles,
    terminals,
    ...computePower({ rows: 1, cols: masks.length, tiles, terminals }),
    rotations: 0
  };
}

describe("Circuit Routing", () => {
  it("rotation horaire de 90° : N→E→S→W→N, quatre tours = identité", () => {
    expect(rotateMask(N, 1)).toBe(E);
    expect(rotateMask(E, 1)).toBe(S);
    expect(rotateMask(W, 1)).toBe(N);
    expect(rotateMask(N | E, 4)).toBe(N | E);
    expect(distinctRotations(N | E | S | W)).toBe(1);
    expect(distinctRotations(N | S)).toBe(2);
    expect(distinctRotations(N | E)).toBe(4);
  });

  it("connexion réciproque obligatoire", () => {
    expect(line([E | W, E | W, E | W]).poweredDestinationIds).toEqual(["d1"]);
    // Pièce du milieu ouverte N/S : pas de connexion avec ses voisines.
    const broken = line([E | W, N | S, E | W]);
    expect(broken.poweredDestinationIds).toEqual([]);
    expect(broken.poweredTiles).toEqual([0]);
  });

  it("le port extérieur de la source doit être ouvert", () => {
    expect(line([E | S, E | W, E | W]).poweredTiles).toEqual([]);
  });

  it("une destination exige son port extérieur ouvert", () => {
    expect(line([E | W, E | W, W | S]).poweredDestinationIds).toEqual([]);
  });

  it("boucles et branches ouvertes ne bloquent pas la victoire", () => {
    const tiles = [tile(E | S | W), tile(W | S), tile(N | E), tile(N | W | E)];
    const terminals = [
      { id: "s1", row: 0, col: 0, outwardPort: 3 as const, kind: "source" as const },
      { id: "d1", row: 1, col: 1, outwardPort: 1 as const, kind: "destination" as const }
    ];
    const power = computePower({ rows: 2, cols: 2, tiles, terminals });
    expect(power.poweredTiles).toEqual([0, 1, 2, 3]);
    expect(power.poweredDestinationIds).toEqual(["d1"]);
  });

  it("pièce verrouillée inchangée, rotation libre comptée sans limite", () => {
    const state = line([E | W, N | S, E | W]);
    state.tiles[0] = tile(E | W, true);
    expect(applyCircuitAction(state, { type: "rotate", row: 0, col: 0 }).rejected).toBe(true);
    let s = state;
    for (let i = 0; i < 9; i++) s = applyCircuitAction(s, { type: "rotate", row: 0, col: 1 }).state;
    expect(s.rotations).toBe(9);
    const won = applyCircuitAction(state, { type: "rotate", row: 0, col: 1 });
    expect(won.outcome).toBe("success");
    expect(tileMask(won.state.tiles[1]!)).toBe(E | W);
  });

  it("refuse les actions hors grille", () => {
    const state = line([E | W, E | W, E | W]);
    expect(applyCircuitAction(state, { type: "rotate", row: 1, col: 0 }).rejected).toBe(true);
    expect(applyCircuitAction(state, { type: "rotate", row: 0, col: -1 }).rejected).toBe(true);
  });

  it("valide les plages et la bordure", () => {
    expect(
      validateCircuitConfig({
        rows: 2,
        cols: 5,
        sourceCount: 1,
        destinationCount: 1,
        lockedCount: 0
      })
    ).not.toEqual([]);
    expect(
      validateCircuitConfig({
        rows: 3,
        cols: 3,
        sourceCount: 4,
        destinationCount: 6,
        lockedCount: 0
      })
    ).not.toEqual([]);
    expect(
      validateCircuitConfig({
        rows: 5,
        cols: 5,
        sourceCount: 1,
        destinationCount: 2,
        lockedCount: 2
      })
    ).toEqual([]);
  });

  for (const difficulty of ["easy", "normal", "hard", "extreme"] as const) {
    it(`préréglage ${difficulty} : 500 grilles réalisables, jamais gagnées au départ`, () => {
      const config = PRESETS["circuit-routing"][difficulty].params;
      for (let seed = 1; seed <= 500; seed++) {
        const { state, witness } = generateCircuitWithWitness(config, seeded(seed));
        expect(state.tiles).toHaveLength(config.rows * config.cols);
        expect(state.tiles.filter((t) => t.locked)).toHaveLength(config.lockedCount);
        expect(state.poweredDestinationIds.length).toBeLessThan(config.destinationCount);
        expect(solvable(state, witness)).toBe(true);
        // Les formes publiées sont canoniques : l'orientation 0 n'est pas la solution.
        expect(state.tiles.every((t) => t.portsMask <= rotateMask(t.portsMask, 1))).toBe(true);
      }
    });
  }

  it("configurations avancées extrêmes", () => {
    const config = { rows: 10, cols: 10, sourceCount: 4, destinationCount: 6, lockedCount: 10 };
    for (let seed = 1; seed <= 50; seed++) {
      const { state, witness } = generateCircuitWithWitness(config, seeded(seed));
      expect(solvable(state, witness)).toBe(true);
    }
    const small = { rows: 3, cols: 3, sourceCount: 1, destinationCount: 5, lockedCount: 8 };
    for (let seed = 1; seed <= 50; seed++) {
      const { state, witness } = generateCircuitWithWitness(small, seeded(seed));
      expect(solvable(state, witness)).toBe(true);
    }
    expect(generateCircuit(small, seeded(1)).rows).toBe(3);
  });
});

/** Le témoin respecte les verrous et alimente toutes les destinations (A35). */
function solvable(state: CircuitState, witness?: (0 | 1 | 2 | 3)[]): boolean {
  if (!witness) return true;
  if (state.tiles.some((t, i) => t.locked && t.rotation !== witness[i])) return false;
  const tiles = state.tiles.map((t, i) => ({ ...t, rotation: witness[i]! }));
  const destinations = state.terminals.filter((t) => t.kind === "destination").length;
  return computePower({ ...state, tiles }).poweredDestinationIds.length === destinations;
}
