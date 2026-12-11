/** The study: every design over the same customers and weeks of work. */
import { type World, customers } from "../world/customers";
import { type DesignSpec, type Row, runDesign } from "../sim/run";

const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const r4 = (x: number) => Math.round(x * 10000) / 10000;

export function summarise(rows: Row[]) {
  const n = rows.length;
  return {
    tasks: n,
    right_first_time: r4(rows.filter((r) => r.rightFirst).length / n),
    edits: rows.reduce((s, r) => s + r.edits, 0),
    edits_per_100: r4((100 * rows.reduce((s, r) => s + r.edits, 0)) / n),
    operator_hours: r4(rows.reduce((s, r) => s + r.minutes, 0) / 60),
    customer_errors: rows.filter((r) => r.customerError).length,
    harm: rows.filter((r) => r.harm).length,
  };
}

export function runSplit(w: World, cfg: any, split: "dev" | "heldout") {
  const t0 = Date.now();
  const seed = w.seeds[split];
  const custs = customers(w, seed);
  const keep = new Set(custs.filter((c) => c.rules.some((r) => r.drift) && c.rules.some((r) => r.scope.consignee)).slice(0, 3).map((c) => c.id));
  const designs: Record<string, any> = {}, weeks: Record<string, any> = {}, late: Record<string, any> = {};
  let examples: any[] = [];
  for (const [name, spec] of Object.entries(cfg.designs as Record<string, DesignSpec>)) {
    const r = runDesign(w, cfg, name, spec, custs, seed, name === cfg.lead ? keep : new Set());
    const rules = spec.memory === "rules";
    designs[name] = { ...summarise(r.rows), learn_weeks_median: rules ? median(r.lags) : null, never_learned: rules ? r.never : null, truth_rules: r.truthRules,
      conflicts_resolved: r.conflicts, wrong_rules_active: r.wrongActive, statuses: r.statuses };
    weeks[name] = Array.from({ length: w.weeks }, (_, k) => summarise(r.rows.filter((x) => x.week === k)));
    late[name] = summarise(r.rows.filter((x) => x.week >= w.weeks - 4));
    if (name === cfg.lead) examples = r.examples;
  }
  const L = late[cfg.lead], N = late.no_memory, M = late.manual_config;
  const derived = {
    edit_cut_vs_no_memory: r4(1 - L.edits_per_100 / N.edits_per_100),
    hours_cut_vs_no_memory: r4(1 - L.operator_hours / N.operator_hours),
    edit_cut_vs_manual: r4(1 - L.edits_per_100 / M.edits_per_100),
    harm_ratio_no_replay: r4(designs.learn_no_replay.harm / Math.max(1, designs[cfg.lead].harm)),
    harm_ratio_notes: r4(designs.notes_memory.harm / Math.max(1, designs[cfg.lead].harm)),
    harm_ratio_no_staleness: r4(designs.learn_no_staleness.harm / Math.max(1, designs[cfg.lead].harm)),
    errors_cut_vs_no_memory: r4(1 - designs[cfg.lead].customer_errors / designs.no_memory.customer_errors),
  };
  const customerNames = Object.fromEntries(custs.filter((c) => keep.has(c.id)).map((c) => [c.id, c.name]));
  return { split, weeks: w.weeks, customers: custs.length, seconds: Math.round((Date.now() - t0) / 100) / 10, designs, late, weeks_by_design: weeks, derived,
    examples, customer_names: customerNames };
}
