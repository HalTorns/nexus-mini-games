import { describe, expect, it } from "vitest";
import {
  applyBreachAction,
  canSelect,
  generateBreach,
  matchObjectives,
  nextAxis,
  PRESETS,
  primaryMatched,
  seeded,
  validateBreachConfig,
  type BreachAction,
  type BreachState
} from "../../src/domain";

// Exemple de la spec (section 7.2), coordonnées en base 1 dans la spec.
const MATRIX = [
  ["BD", "A7", "3F", "E9", "55"],
  ["C2", "55", "E9", "9B", "A7"],
  ["E9", "3F", "55", "C2", "BD"],
  ["9B", "BD", "A7", "E9", "3F"],
  ["55", "C2", "E9", "A7", "9B"]
];
const example = (): BreachState => ({
  matrix: MATRIX,
  bufferSize: 5,
  path: [],
  objectives: [
    { id: "primary", codes: ["A7", "3F", "C2"], required: true },
    { id: "optional-1", codes: ["C2", "9B", "E9"], required: false }
  ],
  matchedObjectiveIds: [],
  submitted: false
});
const select = (row: number, col: number): BreachAction => ({ type: "select", cell: { row, col } });
const run = (state: BreachState, actions: BreachAction[]) =>
  actions.reduce((s, a) => {
    const step = applyBreachAction(s, a);
    expect(step.rejected).toBeFalsy();
    return step.state;
  }, state);

describe("Data Breach", () => {
  it("rejoue l'exemple de la spec : principal et secondaire atteints", () => {
    const s = run(example(), [
      select(0, 1),
      select(2, 1),
      select(2, 3),
      select(1, 3),
      select(1, 2)
    ]);
    expect(s.matchedObjectiveIds).toEqual(["primary", "optional-1"]);
    const end = applyBreachAction(s, { type: "submit" });
    expect(end.outcome).toBe("success");
  });

  it("première ligne obligatoire puis alternance colonne / ligne", () => {
    const s = example();
    expect(canSelect(s, { row: 1, col: 1 })).toBe(false);
    expect(nextAxis([])).toEqual({ axis: "row", index: 0 });
    const s1 = run(s, [select(0, 1)]);
    expect(nextAxis(s1.path)).toEqual({ axis: "col", index: 1 });
    expect(canSelect(s1, { row: 0, col: 2 })).toBe(false);
    const s2 = run(s1, [select(3, 1)]);
    expect(nextAxis(s2.path)).toEqual({ axis: "row", index: 3 });
  });

  it("pas de réutilisation d'une case", () => {
    const s = run(example(), [select(0, 1), select(2, 1)]);
    // Colonne 1 déjà visitée en (0,1) : la ligne 2 propose (2,1) qui est déjà prise.
    expect(canSelect(s, { row: 2, col: 1 })).toBe(false);
  });

  it("buffer limité, undo libre même buffer plein, contrainte recalculée", () => {
    let s = run({ ...example(), bufferSize: 2 }, [select(0, 1), select(2, 1)]);
    expect(applyBreachAction(s, select(2, 3)).rejected).toBe(true);
    s = run(s, [{ type: "undo" }]);
    expect(nextAxis(s.path)).toEqual({ axis: "col", index: 1 });
    s = run(s, [{ type: "undo" }]);
    expect(s.path).toEqual([]);
    expect(applyBreachAction(s, { type: "undo" }).rejected).toBe(true);
  });

  it("objectif annulé n'est plus obtenu ; pas de réussite automatique", () => {
    let s = run(example(), [select(0, 1), select(2, 1), select(2, 3)]);
    expect(primaryMatched(s)).toBe(true);
    s = run(s, [{ type: "undo" }]);
    expect(s.matchedObjectiveIds).toEqual([]);
  });

  it("valider sans le principal = échec de tentative ; secondaire seul insuffisant", () => {
    const s = run(example(), [select(0, 1)]);
    expect(applyBreachAction(s, { type: "submit" }).outcome).toBe("failure");
    const done = applyBreachAction(s, { type: "submit" }).state;
    expect(applyBreachAction(done, { type: "undo" }).rejected).toBe(true);
  });

  it("séquences contiguës exactes et chevauchantes", () => {
    const s = {
      ...example(),
      path: [
        { row: 0, col: 1 },
        { row: 2, col: 1 },
        { row: 2, col: 3 }
      ]
    };
    expect(matchObjectives(s)).toEqual(["primary"]);
    const gap = {
      ...example(),
      path: [
        { row: 0, col: 1 },
        { row: 1, col: 1 },
        { row: 2, col: 1 }
      ]
    };
    expect(matchObjectives(gap)).toEqual([]);
  });

  it("refuse les configurations infaisables", () => {
    const base = { rows: 5, cols: 5, sequenceLength: 4, bufferSize: 6, optionalObjectiveCount: 1 };
    expect(validateBreachConfig(base)).toEqual([]);
    expect(validateBreachConfig({ ...base, sequenceLength: 7 })).not.toEqual([]);
    expect(validateBreachConfig({ ...base, optionalObjectiveCount: 3, bufferSize: 5 })).not.toEqual(
      []
    );
    expect(validateBreachConfig({ ...base, rows: 3, cols: 3, bufferSize: 10 })).not.toEqual([]);
  });

  for (const difficulty of ["easy", "normal", "hard", "extreme"] as const) {
    it(`préréglage ${difficulty} : 500 matrices, objectifs distincts`, () => {
      const config = PRESETS["data-breach"][difficulty].params;
      for (let seed = 1; seed <= 500; seed++) {
        const s = generateBreach(config, seeded(seed));
        expect(s.matrix).toHaveLength(config.rows);
        expect(s.objectives).toHaveLength(1 + config.optionalObjectiveCount);
        expect(s.objectives.filter((o) => o.required)).toHaveLength(1);
        expect(new Set(s.objectives.map((o) => o.codes.join())).size).toBe(s.objectives.length);
        expect(s.path).toEqual([]);
      }
    });
  }

  it("configurations avancées en limite", () => {
    for (let seed = 1; seed <= 30; seed++) {
      generateBreach(
        { rows: 3, cols: 3, sequenceLength: 2, bufferSize: 6, optionalObjectiveCount: 3 },
        seeded(seed)
      );
      generateBreach(
        { rows: 10, cols: 10, sequenceLength: 8, bufferSize: 15, optionalObjectiveCount: 3 },
        seeded(seed)
      );
      // Buffer 9 sur 3×3 : le témoin se replie sur un chemin court (revue 0.1).
      generateBreach(
        { rows: 3, cols: 3, sequenceLength: 2, bufferSize: 9, optionalObjectiveCount: 0 },
        seeded(seed)
      );
    }
  });
});
