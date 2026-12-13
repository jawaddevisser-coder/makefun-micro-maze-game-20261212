// Deterministic randomness for EMBERDEEP: every mine is rebuilt from a seed,
// so the daily maze is the same for everyone who descends that day.

/** Hash any string into a 32-bit unsigned seed (FNV-1a). */
export function hashSeed(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Small fast PRNG (mulberry32) returning floats in [0, 1). */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [low, high] inclusive, drawn from rng. */
export function randInt(rng, low, high) {
  return low + Math.floor(rng() * (high - low + 1));
}

/** Pick one element of list with rng. */
export function pickOne(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Fisher-Yates shuffle in place, driven by rng; returns the same array. */
export function shuffleInPlace(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** The daily seed label, e.g. "2026-12-13", from the local calendar date. */
export function dailySeedLabel(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Seed number for one level of one day: same day + level, same mine. */
export function levelSeed(seedLabel, level) {
  return hashSeed(`emberdeep:${seedLabel}:level:${level}`);
}

/** Stable per-cell hash in [0,1) for procedural rock texture speckles. */
export function cellNoise(x, y, salt = 0) {
  let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
