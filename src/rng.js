// Deterministic pseudo-random number generator (splitmix32 core).
// Every world in Fable Money is reproducible from a single integer seed:
// the same seed always retells the same fable, coin for coin.

export function makeRng(seed) {
  let s = (seed >>> 0) || 0x1a2b3c4d;

  function next() {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z ^= z >>> 16;
    z = Math.imul(z, 0x21f0aaad);
    z ^= z >>> 15;
    z = Math.imul(z, 0x735a2d97);
    z ^= z >>> 15;
    return (z >>> 0) / 4294967296;
  }

  return {
    /** Uniform float in [0, 1). */
    float: next,
    /** Uniform integer in [lo, hi] inclusive. */
    int(lo, hi) {
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    /** Uniform float in [lo, hi). */
    range(lo, hi) {
      return lo + next() * (hi - lo);
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
    /** Uniform pick from a non-empty array. */
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    /** In-place Fisher-Yates shuffle; returns the array. */
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
    /** Approximate normal via sum of uniforms (Irwin-Hall), mean 0, sd 1. */
    gauss() {
      let t = 0;
      for (let i = 0; i < 6; i++) t += next();
      return (t - 3) / Math.sqrt(0.5);
    },
  };
}

/** Hash a string to a 32-bit seed (FNV-1a), so worlds can be named. */
export function seedFromString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
