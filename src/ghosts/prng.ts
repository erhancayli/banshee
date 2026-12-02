/**
 * src/ghosts/prng.ts
 * Deterministic PRNG and Gaussian sampler for the ghost simulator.
 * No DOM, no network, no localStorage.
 */

/**
 * mulberry32 — a fast, deterministic 32-bit PRNG.
 * Returns a closure; calling the returned function advances the state and
 * returns a float in [0, 1).  Same seed → identical sequence every run.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * gaussian — standard-normal sample via the Box–Muller transform.
 * Consumes two values from `prng`.
 * Uses u1 = 1 - prng() to keep u1 in (0, 1] and avoid ln(0).
 */
export function gaussian(prng: () => number): number {
  const u1 = 1 - prng(); // (0, 1] — avoids ln(0)
  const u2 = prng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
