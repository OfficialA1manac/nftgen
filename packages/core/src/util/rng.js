// Deterministic, seedable RNG utilities.
// Everything in the generator flows from a single collection seed so that a
// collection is byte-for-byte reproducible — which is what makes the provenance
// hash meaningful.

/** FNV-1a 32-bit hash of a string. */
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32 — small, fast, good enough for art generation. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.seed = typeof seed === 'string' ? hash32(seed) : seed >>> 0;
    this._next = mulberry32(this.seed);
  }
  /** float in [0,1) */
  next() { return this._next(); }
  /** float in [min,max) */
  float(min, max) { return min + this.next() * (max - min); }
  /** integer in [min,max] inclusive */
  int(min, max) { return Math.floor(this.float(min, max + 1)); }
  bool(p = 0.5) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  /** Fisher-Yates, returns a new array. */
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /**
   * Weighted pick over [{ weight, ... }]. Items without a weight count as 1.
   * Returns the item itself.
   */
  weighted(items) {
    let total = 0;
    for (const it of items) total += it.weight ?? 1;
    let r = this.next() * total;
    for (const it of items) {
      r -= it.weight ?? 1;
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  }
  /** Derive an independent child stream, namespaced by label. */
  child(label) { return new Rng((this.seed ^ hash32(label)) >>> 0); }
}

/** Deterministic per-token seed derived from collection seed + index. */
export function tokenSeed(collectionSeed, index) {
  return (hash32(`${collectionSeed}#${index}`) ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
}
