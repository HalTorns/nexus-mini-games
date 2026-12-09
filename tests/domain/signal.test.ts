import { describe, expect, it } from "vitest";
import {
  accuracy,
  applySignalAction,
  formatAccuracy,
  generateSignal,
  isValidWave,
  phaseError,
  PRESETS,
  seeded,
  signalSuccess
} from "../../src/domain";

describe("Signal Sync", () => {
  it("bornes et quantification des trois paramètres", () => {
    expect(isValidWave({ frequency: 10, amplitude: 10, phase: 0 })).toBe(true);
    expect(isValidWave({ frequency: 50, amplitude: 80, phase: 355 })).toBe(true);
    expect(isValidWave({ frequency: 9, amplitude: 10, phase: 0 })).toBe(false);
    expect(isValidWave({ frequency: 10, amplitude: 81, phase: 0 })).toBe(false);
    expect(isValidWave({ frequency: 10, amplitude: 10, phase: 360 })).toBe(false);
    expect(isValidWave({ frequency: 10, amplitude: 10, phase: 3 })).toBe(false);
    expect(isValidWave({ frequency: 10.5, amplitude: 10, phase: 0 })).toBe(false);
  });

  it("erreur de phase circulaire (355° / 0°)", () => {
    expect(phaseError(355, 0)).toBe(5);
    expect(phaseError(0, 180)).toBe(180);
    expect(phaseError(90, 270)).toBe(180);
  });

  it("score borné et déterministe", () => {
    const t = { frequency: 30, amplitude: 40, phase: 90 };
    expect(accuracy(t, t)).toBe(10000);
    expect(accuracy({ ...t, frequency: 31 }, t)).toBe(10000 - 220);
    expect(accuracy({ frequency: 10, amplitude: 80, phase: 270 }, t)).toBe(0);
  });

  it("affichage arrondi vers le bas", () => {
    expect(formatAccuracy(9499)).toBe("94,9");
    expect(formatAccuracy(9500)).toBe("95,0");
  });

  it("réglage jamais terminal ; validation acceptée seulement au seuil", () => {
    const target = { frequency: 30, amplitude: 40, phase: 90 };
    const state = {
      target,
      player: { frequency: 10, amplitude: 10, phase: 0 },
      requiredAccuracyPct: 95,
      accuracy: 0
    };
    // 2 pas de fréquence (440) + 1 d'amplitude (65) = 9495 < 9500
    const below = applySignalAction(state, {
      type: "set-wave",
      wave: { frequency: 32, amplitude: 41, phase: 90 }
    });
    expect(below.outcome).toBe("ongoing");
    expect(applySignalAction(below.state, { type: "submit" }).rejected).toBe(true);
    // 5 degrés de phase = 110 ; 2 pas d'amplitude = 130 → 9760
    const at = applySignalAction(state, {
      type: "set-wave",
      wave: { frequency: 30, amplitude: 42, phase: 95 }
    });
    expect(at.outcome).toBe("ongoing");
    expect(at.state.target).toEqual(target);
    expect(applySignalAction(at.state, { type: "submit" }).outcome).toBe("success");
    expect(
      applySignalAction(state, {
        type: "set-wave",
        wave: { frequency: 30, amplitude: 40, phase: 362 }
      }).rejected
    ).toBe(true);
  });

  it("réglage partiel : seuls les paramètres envoyés changent", () => {
    const state = {
      target: { frequency: 30, amplitude: 40, phase: 90 },
      player: { frequency: 10, amplitude: 10, phase: 0 },
      requiredAccuracyPct: 95,
      accuracy: 0
    };
    const next = applySignalAction(state, { type: "set-wave", wave: { amplitude: 40 } });
    expect(next.state.player).toEqual({ frequency: 10, amplitude: 40, phase: 0 });
  });

  for (const difficulty of ["easy", "normal", "hard", "extreme"] as const) {
    it(`préréglage ${difficulty} : cible atteignable à 100 %, départ non réussi`, () => {
      const config = PRESETS["signal-sync"][difficulty].params;
      for (let seed = 1; seed <= 500; seed++) {
        const s = generateSignal(config, seeded(seed));
        expect(isValidWave(s.target) && isValidWave(s.player)).toBe(true);
        expect(signalSuccess(s)).toBe(false);
        expect(accuracy(s.target, s.target)).toBe(10000);
      }
    });
  }
  it("seuil 100 % atteignable", () => {
    const s = generateSignal({ requiredAccuracyPct: 100 }, seeded(4));
    const synced = applySignalAction(s, { type: "set-wave", wave: s.target });
    expect(synced.outcome).toBe("ongoing");
    expect(applySignalAction(synced.state, { type: "submit" }).outcome).toBe("success");
  });
});
