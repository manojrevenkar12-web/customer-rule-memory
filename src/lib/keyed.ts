/**
 * Keyed randomness: every draw is a pure function of named keys (seed, customer, week, task, purpose), never of call
 * order, so every design meets the same customers, the same tasks and the same model slips.
 */
function cyrb53(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Uniform [0, 1) fixed by the keys. */
export function u(...keys: (string | number)[]): number {
  return cyrb53(keys.join("\u001f")) / 2 ** 53;
}

export function int(lo: number, hi: number, ...keys: (string | number)[]): number {
  return lo + Math.floor(u(...keys) * (hi - lo + 1));
}

export function pick<T>(xs: readonly T[], ...keys: (string | number)[]): T {
  return xs[Math.floor(u(...keys) * xs.length)] as T;
}

export function hexId(prefix: string, ...keys: (string | number)[]): string {
  return `${prefix}-${cyrb53(keys.join("\u001f")).toString(16).padStart(14, "0").slice(-8)}`;
}
