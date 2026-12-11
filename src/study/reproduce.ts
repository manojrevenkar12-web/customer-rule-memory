/** A rerun of the study must match the committed results: counts, verdicts and paths exactly, reals within tolerance. */
import { type Claim, evaluate } from "./claims";

function leaves(d: any, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (d && typeof d === "object") for (const [k, v] of Object.entries(d)) leaves(v, prefix ? `${prefix}.${k}` : k, out);
  else out[prefix] = d;
  return out;
}

export function check(committed: any, rerun: any, claims: Claim[], tol: { rel: number; abs: number }) {
  const strip = (x: any) => { const { seconds, ...rest } = x; return rest; };
  const a = leaves(strip(committed)), b = leaves(strip(rerun));
  const problems: string[] = [];
  const ka = Object.keys(a), kb = new Set(Object.keys(b));
  if (ka.length !== kb.size || ka.some((k) => !kb.has(k))) problems.push("keys differ");
  for (const k of ka) {
    const x = a[k], y = b[k];
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number" && !Number.isInteger(x)) {
      if (Math.abs(x - y) > Math.max(tol.abs, tol.rel * Math.max(Math.abs(x), Math.abs(y)))) problems.push(`${k}: ${x} vs ${y}`);
    } else problems.push(`${k}: ${x} != ${y}`);
  }
  const va = evaluate(committed, claims), vb = evaluate(rerun, claims);
  va.forEach((c, i) => { if (c.holds !== vb[i]?.holds) problems.push(`claim ${c.id} changed`); });
  return { ok: problems.length === 0, problems };
}
