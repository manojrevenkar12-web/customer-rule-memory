/** Run one design over the weeks: the platform (or a baseline) produces outputs, simulated operators review them, the
 * memory learns from what they did. The customers' truth scores it. */
import { apply, defaultOutput, same } from "../domain/engine";
import { describe, ruleKey, type Output, type Rule, type Task } from "../domain/types";
import { u } from "../lib/keyed";
import { NotesMemory } from "../platform/notes";
import { RuleMemory, type MemoryConfig } from "../platform/memory";
import { type Customer, type TruthRule, type World, liveRules } from "../world/customers";
import { emails, review, tasks } from "../world/work";
import { SimProposer, type ModelProfile } from "./proposer";

export interface DesignSpec { memory: "none" | "manual" | "notes" | "rules"; replay?: boolean; scope_refine?: boolean; staleness?: boolean }

export function memoryConfig(cfg: any, d: DesignSpec): MemoryConfig {
  return { replay: !!d.replay, scopeRefine: !!d.scope_refine, staleness: !!d.staleness, replayWeeks: cfg.replay.weeks, minExplains: cfg.replay.min_explains,
    minPrecision: cfg.replay.min_precision, overrides: cfg.staleness.overrides, windowWeeks: cfg.staleness.window_weeks };
}

/** People configuring rules by hand from customers' emails, as forwarders do today. */
class ManualConfig {
  private rules: { rule: Rule; from: number }[] = [];
  constructor(private w: World, private seed: number) {}
  /** A person reads the customer's email (correctly) and, most of the time, configures the rule a week later. */
  email(c: Customer, truth: TruthRule, week: number): void {
    if (u(this.seed, c.id, week, ruleKey(truth), "configured") >= this.w.manual.configured) return;
    if (truth.drift) this.rules = this.rules.filter((x) => !(x.rule.scope.customer === c.id && x.rule.body.kind === truth.body.kind && x.rule.scope.consignee === truth.scope.consignee));
    this.rules.push({ rule: { body: truth.body, scope: truth.scope, ...(truth.temporary && truth.to !== undefined ? { until: truth.to - 1 } : {}) }, from: week + this.w.manual.delay_weeks });
  }
  output(t: Task): Output {
    return apply(this.rules.filter((x) => x.from <= t.week).map((x) => x.rule), t);
  }
}

export interface Row { customer: string; week: number; kind: string; rightFirst: boolean; edits: number; minutes: number; customerError: boolean; harm: boolean; oneOff: boolean }

export function runDesign(w: World, cfg: any, name: string, d: DesignSpec, custs: Customer[], seed: number, keep: Set<string> = new Set()) {
  const profile: ModelProfile = w.models[cfg.model];
  const mem = d.memory === "rules" ? new RuleMemory(memoryConfig(cfg, d)) : null;
  const notes = d.memory === "notes" ? new NotesMemory(profile.notes_follow, seed) : null;
  const manual = d.memory === "manual" ? new ManualConfig(w, seed) : null;
  const props = new Map(custs.map((c) => [c.id, new SimProposer(c, profile, seed)]));
  const rows: Row[] = [];
  const learned: Record<string, number> = {};
  const mattered: Record<string, number> = {};  // how often each true rule changed what the right output was
  for (let week = 0; week < w.weeks; week++) {
    for (const c of custs) {
      for (const e of emails(seed, c, week)) {
        for (const r of props.get(c.id)!.fromEmail(e)) {
          mem?.addEvidence(r, { type: "email", id: e.id, week });
          notes?.add(r, week);
        }
      }
      for (const r of c.rules) if (r.emailed && r.from === week) manual?.email(c, r, week);
      for (const t of tasks(w, seed, c, week)) {
        const out = mem ? mem.output(t) : notes ? notes.output(t) : manual ? manual.output(t) : defaultOutput(t);
        const live = liveRules(c, week);
        for (const r of live) if (!same(apply(live, t), apply(live.filter((x) => x !== r), t))) mattered[`${c.id}:${ruleKey(r)}`] = (mattered[`${c.id}:${ruleKey(r)}`] ?? 0) + 1;
        const rv = review(w, seed, c, t, out);
        rows.push({ customer: c.id, week, kind: t.kind, rightFirst: same(out, rv.correct), edits: rv.corrections.length, minutes: rv.minutes,
          customerError: rv.missed > 0, harm: !same(out, rv.correct) && same(defaultOutput(t), rv.correct), oneOff: rv.oneOff });
        mem?.record(t, out, rv.accepted, rv.corrections);
        for (const cor of rv.corrections) {
          for (const r of props.get(c.id)!.fromCorrection(cor)) {
            mem?.addEvidence(r, { type: "correction", id: cor.id, week, consignee: cor.consignee, mode: cor.mode });
            notes?.add(r, week);
          }
        }
      }
    }
    mem?.step(week);
    if (mem) {
      for (const c of custs) {
        const live = new Set(mem.active(c.id).map(ruleKey));
        for (const r of liveRules(c, week)) {
          const k = `${c.id}:${ruleKey(r)}`;
          if (learned[k] === undefined && live.has(ruleKey(r))) learned[k] = week;
        }
      }
    }
  }
  const lags: number[] = [];
  let never = 0, truthRules = 0;
  for (const c of custs) {
    for (const r of c.rules) {
      const k = `${c.id}:${ruleKey(r)}`;
      if (r.temporary || (r.to !== undefined && r.to - r.from < 4) || r.from > w.weeks - 4 || (mattered[k] ?? 0) < 3) continue;  // rules that mattered at least 3 times
      truthRules += 1;
      if (learned[k] === undefined) never += 1; else lags.push(learned[k]! - r.from);
    }
  }
  const examples = mem ? mem.all().filter((e) => keep.has(e.rule.scope.customer)).map((e) => ({ id: e.id, customer: e.rule.scope.customer, rule: describe(e.rule),
    status: e.status, sources: e.sources.map((s) => ({ type: s.type, id: s.id, week: s.week })), replay: e.replay ?? null, log: e.log })) : [];
  const wrongActive = mem ? custs.reduce((s, c) => {
    const truth = new Set(liveRules(c, w.weeks - 1).map(ruleKey));
    return s + mem.active(c.id).filter((r) => !truth.has(ruleKey(r))).length;
  }, 0) : 0;
  return { rows, lags, never, truthRules, conflicts: mem?.conflicts ?? 0, examples, wrongActive, notes: notes?.count() ?? 0,
    statuses: mem ? countBy(mem.all().map((e) => e.status)) : {} };
}

function countBy(xs: string[]): Record<string, number> {
  return xs.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {} as Record<string, number>);
}
