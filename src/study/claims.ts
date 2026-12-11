/** Evaluate pre-registered claims against a results file. A claim holds only if every one of its checks holds. */
const OPS: Record<string, (a: number, b: number) => boolean> = { ">=": (a, b) => a >= b, ">": (a, b) => a > b, "<=": (a, b) => a <= b, "<": (a, b) => a < b, "==": (a, b) => a === b };

export function get(d: any, path: string): any {
  return path.split(".").reduce((cur, p) => (Array.isArray(cur) ? cur[Number(p)] : cur?.[p]), d);
}

export interface ClaimCheck { path: string; op: string; value?: number; ref?: string; factor?: number }
export interface Claim { id: string; text: string; checks: ClaimCheck[] }

export function evaluate(results: any, claims: Claim[]) {
  return claims.map((cl) => {
    const checks = cl.checks.map((c) => {
      const lhs = Number(get(results, c.path));
      const rhs = (c.ref !== undefined ? Number(get(results, c.ref)) : Number(c.value)) * (c.factor ?? 1);
      return { path: c.path, op: c.op, lhs: Math.round(lhs * 10000) / 10000, rhs: Math.round(rhs * 10000) / 10000, ok: OPS[c.op]!(lhs, rhs) };
    });
    return { id: cl.id, text: cl.text, holds: checks.every((c) => c.ok), checks };
  });
}
