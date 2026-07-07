// Telemetry is the world's diary of numbers: daily series from which the
// Storyteller's motif detectors read the shape of history — moving
// averages, drawdowns, velocity, inequality.

export class Telemetry {
  constructor() {
    this.series = {
      grainPrice: [],
      glimmerPrice: [],
      glimmerVolume: [],
      grainVolume: [],
      velocity: [], // coppers traded today / total supply
      gini: [], // inequality of coin holdings
      defaults: [], // loan defaults today
      hunger: [], // total hunger across all souls
      loansOpen: [],
      production: [], // grain grown today
    };
  }

  record(name, value) {
    this.series[name].push(value);
  }

  last(name) {
    const s = this.series[name];
    return s.length ? s[s.length - 1] : null;
  }

  /** Moving average of the trailing n points (or fewer if young). */
  ma(name, n) {
    const s = this.series[name];
    if (!s.length) return null;
    const start = Math.max(0, s.length - n);
    let sum = 0;
    for (let i = start; i < s.length; i++) sum += s[i];
    return sum / (s.length - start);
  }

  /** Max over the trailing n points. */
  maxN(name, n) {
    const s = this.series[name];
    if (!s.length) return null;
    let m = -Infinity;
    for (let i = Math.max(0, s.length - n); i < s.length; i++) m = Math.max(m, s[i]);
    return m;
  }

  /** Sum over the trailing n points. */
  sumN(name, n) {
    const s = this.series[name];
    let sum = 0;
    for (let i = Math.max(0, s.length - n); i < s.length; i++) sum += s[i];
    return sum;
  }

  /** Mean over an absolute index range [from, to). */
  meanRange(name, from, to) {
    const s = this.series[name];
    const a = Math.max(0, from);
    const b = Math.min(s.length, to);
    if (b <= a) return null;
    let sum = 0;
    for (let i = a; i < b; i++) sum += s[i];
    return sum / (b - a);
  }

  length() {
    return this.series.grainPrice.length;
  }
}

/** Gini coefficient of a list of non-negative holdings. 0 = equality. */
export function gini(values) {
  const v = [...values].sort((a, b) => a - b);
  const n = v.length;
  if (n === 0) return 0;
  let cum = 0;
  let weighted = 0;
  for (let i = 0; i < n; i++) {
    cum += v[i];
    weighted += v[i] * (i + 1);
  }
  if (cum === 0) return 0;
  return (2 * weighted) / (n * cum) - (n + 1) / n;
}
