/** What turns one correction or one email into rule candidates. The simulated model and Claude implement it. */
import type { Correction, Email, Rule } from "../domain/types";

export interface Proposer {
  fromCorrection(c: Correction): Promise<Rule[]> | Rule[];
  fromEmail(e: Email): Promise<Rule[]> | Rule[];
}

const KINDS = ["no_delivery_day", "delivery_window", "invoice_day", "merge_lines", "rename_line", "currency", "po_hold"];

/** Model output is data: keep only rules that fit the language and the customer it was asked about. */
export function validRule(x: any, customer: string): Rule | null {
  const b = x?.body;
  if (!b || !KINDS.includes(b.kind)) return null;
  const day = (d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
  const ok = {
    no_delivery_day: () => day(b.day), invoice_day: () => day(b.day),
    delivery_window: () => Number.isInteger(b.start) && Number.isInteger(b.end) && b.start >= 0 && b.end <= 24 && b.start < b.end,
    merge_lines: () => Array.isArray(b.codes) && b.codes.length === 2 && typeof b.label === "string" && b.label.length > 0 && b.label.length < 60,
    rename_line: () => typeof b.code === "string" && typeof b.label === "string" && b.label.length > 0 && b.label.length < 60,
    currency: () => b.currency === "EUR", po_hold: () => true,
  }[b.kind as string]!();
  if (!ok) return null;
  const scope = { customer, ...(typeof x.scope?.consignee === "string" ? { consignee: x.scope.consignee } : {}),
    ...(["ocean", "air", "truck"].includes(x.scope?.mode) ? { mode: x.scope.mode } : {}) };
  const body = b.kind === "merge_lines" ? { ...b, codes: [...b.codes].sort() } : b;
  return { body, scope, ...(Number.isInteger(x.until) ? { until: x.until } : {}) } as Rule;
}
