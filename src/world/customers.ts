/**
 * Customers and their unwritten rules: the truth. Only src/sim and src/study read this module; the platform learns a
 * customer's rules from corrections and emails.
 */
import { hexId, int, pick, u } from "../lib/keyed";
import { DAYS, type Mode, type Rule, type RuleBody } from "../domain/types";

export interface TruthRule extends Rule { from: number; to?: number; emailed: boolean; temporary?: boolean; drift?: boolean }
export interface Customer { id: string; name: string; consignees: string[]; modes: Mode[]; rules: TruthRule[] }
export type World = Record<string, any>;

const NAMES = ["Nordlicht", "Kestrel", "Alba", "Fjord", "Mirabel", "Oakline", "Tessel", "Brightwater", "Calder", "Verano", "Lumen", "Harbor & Pine",
  "Saltmarsh", "Quill", "Ember", "Rowan", "Atlas Home", "Pebble", "Juniper", "Marlowe"];
const MERGES: [[string, string], string][] = [[["DOC", "THC"], "Port charges"], [["DRY", "FSC"], "Inland transport"], [["FSC", "OFR"], "Freight all-in"], [["CUS", "DOC"], "Customs & docs"]];  // codes sorted: one rule, one key
const RENAMES: [string, string][] = [["THC", "THC"], ["CUS", "Customs brokerage"], ["DOC", "Admin fee"], ["DRY", "Trucking"], ["OFR", "Sea freight"]];

function weighted<T extends string>(w: Record<T, number>, ...keys: (string | number)[]): T {
  const entries = Object.entries(w) as [T, number][];
  const total = entries.reduce((s, [, v]) => s + v, 0);
  let x = u(...keys) * total;
  for (const [k, v] of entries) { if ((x -= v) < 0) return k; }
  return entries[entries.length - 1]![0];
}

function body(kind: RuleBody["kind"], ...k: (string | number)[]): RuleBody {
  switch (kind) {
    case "no_delivery_day": return { kind, day: int(0, 4, ...k, "day") };
    case "delivery_window": { const s = pick([6, 7, 9, 10], ...k, "start"); return { kind, start: s, end: s + 4 }; }
    case "invoice_day": return { kind, day: int(0, 4, ...k, "day") };
    case "merge_lines": { const [codes, label] = pick(MERGES, ...k, "merge"); return { kind, codes, label }; }
    case "rename_line": { const [code, label] = pick(RENAMES, ...k, "rename"); return { kind, code, label }; }
    case "currency": return { kind, currency: "EUR" };
    default: return { kind: "po_hold" };
  }
}

const APPT = new Set(["no_delivery_day", "delivery_window"]);

export function customers(w: World, seed: number): Customer[] {
  const out: Customer[] = [];
  for (let i = 0; i < w.customers; i++) {
    const id = hexId("cus", seed, i);
    const name = `${NAMES[i % NAMES.length]} ${["Living", "Goods", "Supply", "Outdoor", "Brands"][Math.floor(i / NAMES.length) % 5]}`;
    const nCon = int(w.consignees_per_customer[0], w.consignees_per_customer[1], seed, i, "ncon");
    const consignees = [...new Set(Array.from({ length: nCon }, (_, k) => pick(w.consignees, seed, i, "con", k)))] as string[];
    const modes = (["ocean", "air", "truck"] as Mode[]).filter((m, k) => m === "ocean" || u(seed, i, "mode", k) < 0.5);
    const rules: TruthRule[] = [];
    const seen = new Set<string>();
    const n = int(w.rules_per_customer[0], w.rules_per_customer[1], seed, i, "nrules");
    for (let r = 0; r < n * 3 && rules.length < n; r++) {
      const kind = weighted(w.kinds, seed, i, "kind", r) as RuleBody["kind"];
      const b = body(kind, seed, i, r);
      const scoped = u(seed, i, "scoped", r) < w.scoped_share[APPT.has(kind) ? "appointment" : "invoice"];
      const scope = { customer: id, ...(scoped && APPT.has(kind) ? { consignee: pick(consignees, seed, i, "scon", r) } : {}),
        ...(scoped && !APPT.has(kind) && modes.length > 1 ? { mode: pick(modes, seed, i, "smode", r) } : {}) };
      const key = `${kind}|${scope.consignee ?? ""}|${scope.mode ?? ""}|${kind === "merge_lines" || kind === "rename_line" ? JSON.stringify(b) : ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const from = u(seed, i, "late", r) < w.late_rule_share ? int(2, w.weeks - 4, seed, i, "from", r) : 0;
      rules.push({ body: b, scope, from, emailed: u(seed, i, "email", r) < w.emailed_share });
    }
    if (u(seed, i, "drift") < w.drift_share) {
      const idx = rules.findIndex((r) => ["invoice_day", "no_delivery_day", "delivery_window"].includes(r.body.kind));
      if (idx >= 0) {
        const old = rules[idx]!;
        const at = int(Math.max(old.from + 3, 4), w.weeks - 3, seed, i, "driftat");
        if (at < w.weeks - 1) {
          old.to = at;
          let nb = body(old.body.kind, seed, i, "drift", 1);
          if (JSON.stringify(nb) === JSON.stringify(old.body)) nb = body(old.body.kind, seed, i, "drift", 2);
          if (JSON.stringify(nb) !== JSON.stringify(old.body)) rules.push({ body: nb, scope: old.scope, from: at, emailed: u(seed, i, "driftmail") < 0.5, drift: true });
          else delete old.to;
        }
      }
    }
    if (u(seed, i, "temp") < w.temporary_share) {
      const at = int(2, w.weeks - 4, seed, i, "tempat");
      const day = int(0, 4, seed, i, "tempday");
      const con = pick(consignees, seed, i, "tempcon");
      if (!rules.some((r) => r.body.kind === "no_delivery_day" && (r.body as { day: number }).day === day))
        rules.push({ body: { kind: "no_delivery_day", day }, scope: { customer: id, consignee: con }, from: at, to: at + int(2, 3, seed, i, "templen"),
          emailed: u(seed, i, "tempmail") < 0.6, temporary: true });
    }
    out.push({ id, name, consignees, modes, rules });
  }
  return out;
}

export function liveRules(c: Customer, week: number): Rule[] {
  return c.rules.filter((r) => r.from <= week && (r.to === undefined || week < r.to));
}

export function emailText(c: Customer, r: TruthRule): string {
  const b = r.body;
  const where = r.scope.consignee ? ` to ${r.scope.consignee}` : "";
  const mode = r.scope.mode ? ` for ${r.scope.mode} shipments` : "";
  const until = r.temporary && r.to !== undefined ? ` until week ${r.to - 1}` : "";
  const lead = r.drift ? "Change of plan: from now on" : "Please note: from now on";
  switch (b.kind) {
    case "no_delivery_day": return `${lead}, no deliveries${where} on ${DAYS[b.day]}s${until}. The dock is closed.`;
    case "delivery_window": return `${lead}, deliveries${where} only between ${b.start}:00 and ${b.end}:00.`;
    case "invoice_day": return `${lead}, please send our invoices${mode} only on ${DAYS[b.day]}s.`;
    case "merge_lines": return `${lead}, please show ${b.codes.join(" and ")} as one line called "${b.label}"${mode}.`;
    case "rename_line": return `${lead}, please call the ${b.code} line "${b.label}" on our invoices${mode}.`;
    case "currency": return `${lead}, please invoice us in EUR${mode}.`;
    default: return `${lead}, do not send any invoice without our PO number${mode}; hold it until we send one.`;
  }
}
