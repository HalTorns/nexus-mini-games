/** Source aléatoire injectable : `next()` renvoie un réel dans [0, 1). */
export interface RandomSource {
  next(): number;
}

/** PRNG reproductible (mulberry32) pour les tests et le développement. */
export function seeded(seed: number): RandomSource {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  };
}

/** Entier uniforme dans [min, max]. */
export const int = (rng: RandomSource, min: number, max: number) =>
  min + Math.floor(rng.next() * (max - min + 1));

export const pick = <T>(rng: RandomSource, list: readonly T[]): T =>
  list[Math.floor(rng.next() * list.length)]!;

export function shuffle<T>(rng: RandomSource, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Erreur de génération contrôlée, affichée au MJ. */
export class GenerationError extends Error {}
