import { GenerationError, int, type RandomSource } from "../random";
import type { EngineStep } from "./contract";

export interface SignalConfig {
  requiredAccuracyPct: number;
}

/**
 * Onde quantifiée sur des pas entiers : fréquence en dixièmes de Hz (10–50), amplitude 10–80,
 * phase en degrés multiples de 5 (0–355).
 */
export interface Wave {
  frequency: number;
  amplitude: number;
  phase: number;
}

export interface SignalState {
  target: Wave;
  player: Wave;
  requiredAccuracyPct: number;
  /** Précision en centièmes de point (0–10000), calculée par l'autorité. */
  accuracy: number;
}

/**
 * Seuls les paramètres modifiés sont envoyés : un écho en retard n'écrase pas un autre réglage.
 * Régler ne termine jamais la tentative : le participant valide (`submit`) une fois synchronisé.
 */
export type SignalAction = { type: "set-wave"; wave: Partial<Wave> } | { type: "submit" };

export const WAVE_RANGES = {
  frequency: { min: 10, max: 50, step: 1 },
  amplitude: { min: 10, max: 80, step: 1 },
  phase: { min: 0, max: 355, step: 5 }
} as const;

export function isValidWave(wave: Wave): boolean {
  return (Object.keys(WAVE_RANGES) as (keyof Wave)[]).every((key) => {
    const { min, max, step } = WAVE_RANGES[key];
    const v = wave[key];
    return Number.isInteger(v) && v >= min && v <= max && (v - min) % step === 0;
  });
}

export const phaseError = (a: number, b: number) => {
  const delta = Math.abs(a - b) % 360;
  return Math.min(delta, 360 - delta);
};

/**
 * Score déterministe en centièmes : 100 − 22·|Δf (Hz)| − 0,65·|ΔA| − 0,22·Δφ (°), borné à [0, 100].
 * Δf est en dixièmes, d'où 220 centièmes par pas.
 */
export function accuracy(player: Wave, target: Wave): number {
  const raw =
    10000 -
    220 * Math.abs(player.frequency - target.frequency) -
    65 * Math.abs(player.amplitude - target.amplitude) -
    22 * phaseError(player.phase, target.phase);
  return Math.max(0, Math.min(10000, raw));
}

/** Affichage arrondi vers le bas : jamais un score affiché suffisant sans réussite. */
export const formatAccuracy = (hundredths: number) =>
  (Math.floor(hundredths / 10) / 10).toFixed(1).replace(".", ",");

export const signalSuccess = (state: SignalState) =>
  state.accuracy >= state.requiredAccuracyPct * 100;

export function validateSignalConfig(c: SignalConfig): string[] {
  const v = c.requiredAccuracyPct;
  return Number.isInteger(v) && v >= 80 && v <= 100
    ? []
    : ["La précision requise doit être comprise entre 80 et 100 %."];
}

function randomWave(rng: RandomSource): Wave {
  const { frequency: f, amplitude: a, phase: p } = WAVE_RANGES;
  return {
    frequency: int(rng, f.min, f.max),
    amplitude: int(rng, a.min, a.max),
    phase: int(rng, 0, (p.max - p.min) / p.step) * p.step
  };
}

export function generateSignal(config: SignalConfig, rng: RandomSource): SignalState {
  const errors = validateSignalConfig(config);
  if (errors.length) throw new GenerationError(errors.join(" "));
  const target = randomWave(rng);
  if (accuracy(target, target) !== 10000) throw new GenerationError("Cible inaccessible.");
  for (let attempt = 0; attempt < 200; attempt++) {
    const player = randomWave(rng);
    const score = accuracy(player, target);
    // Départ franchement éloigné de la cible, toujours sous le seuil.
    if (score < config.requiredAccuracyPct * 100 && score < 7000)
      return { target, player, requiredAccuracyPct: config.requiredAccuracyPct, accuracy: score };
  }
  throw new GenerationError("Impossible de générer un signal de départ.");
}

export function applySignalAction(
  state: SignalState,
  action: SignalAction
): EngineStep<SignalState> {
  const reject = { state, outcome: "ongoing", rejected: true } as const;
  if (action.type === "submit")
    return signalSuccess(state) ? { state, outcome: "success" } : reject;
  const merged = { ...state.player, ...action.wave };
  if (action.type !== "set-wave" || !isValidWave(merged)) return reject;
  const player = { frequency: merged.frequency, amplitude: merged.amplitude, phase: merged.phase };
  return {
    state: { ...state, player, accuracy: accuracy(player, state.target) },
    outcome: "ongoing"
  };
}
