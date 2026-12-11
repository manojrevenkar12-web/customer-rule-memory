/**
 * Rule memory: a customer's rules as typed, scoped, versioned entries with provenance. Evidence (operator corrections,
 * customer emails) turns into candidates; a candidate goes live only after replaying it against the customer's recent
 * accepted work; live rules that operators keep undoing are retired. Everything a rule does is traceable to its sources.
 */
import { apply, diff, inScope } from "../domain/engine";
import { describe, ruleKey, slot, type Output, type Rule, type Scope, type Task } from "../domain/types";

export type Status = "candidate" | "active" | "rejected" | "retired" | "superseded";
export interface Source { type: "correction" | "email"; id: string; week: number; consignee?: string; mode?: string }
export interface ReplayResult { explains: number; breaks: number; precision: number; tasks: number; scope: Scope }
export interface Entry {
  id: string; rule: Rule; key: string; slot: string; status: Status; sources: Source[]; firstWeek: number;
  activatedWeek?: number; endedWeek?: number; replay?: ReplayResult; overrides: { week: number; correction: string }[];
  log: { week: number; what: string; detail?: string }[];
}
export interface MemoryConfig { replay: boolean; scopeRefine: boolean; staleness: boolean; replayWeeks: number; minExplains: number; minPrecision: number;
  overrides: number; windowWeeks: number }
export interface Done { task: Task; produced: Output; accepted: Output; week: number }
export interface Snapshot { entries: Entry[]; history: [string, Done[]][]; conflicts: number }

export class RuleMemory {
  readonly entries = new Map<string, Entry>();
  private history = new Map<string, Done[]>();
  conflicts = 0;
  constructor(readonly cfg: MemoryConfig) {}

  activeEntries(customer: string): Entry[] {
    return [...this.entries.values()].filter((e) => e.status === "active" && e.rule.scope.customer === customer);
  }
  active(customer: string): Rule[] {
    return this.activeEntries(customer).map((e) => e.rule);
  }
  output(t: Task): Output {
    return apply(this.active(t.customer), t);
  }

  /** Evidence for a rule: from one correction or one email. Repeated evidence for the same rule adds support. */
  addEvidence(rule: Rule, src: Source): Entry {
    const key = ruleKey(rule);
    let e = this.entries.get(key);
    if (!e) {
      e = { id: `rule-${this.entries.size + 1}`, rule, key, slot: slot(rule), status: "candidate", sources: [], firstWeek: src.week, overrides: [], log: [] };
      this.entries.set(key, e);
      e.log.push({ week: src.week, what: "proposed", detail: `${describe(rule)} (from ${src.type} ${src.id})` });
    }
    if (!e.sources.some((s) => s.id === src.id)) e.sources.push(src);
    if (e.status === "rejected" || e.status === "retired") { e.status = "candidate"; e.log.push({ week: src.week, what: "reopened", detail: `new ${src.type}` }); }
    return e;
  }

  /** What the operator finally accepted for a task, and any edits that undid what a live rule did. */
  record(t: Task, produced: Output, accepted: Output, corrections: { id: string; field: string; before: unknown }[]): void {
    const h = this.history.get(t.customer) ?? [];
    h.push({ task: t, produced, accepted, week: t.week });
    this.history.set(t.customer, h);
    for (const e of this.activeEntries(t.customer)) {
      if (!inScope(e.rule, t)) continue;
      const others = this.active(t.customer).filter((r) => r !== e.rule);
      const touched = diff(apply(others, t), produced).map((d) => d.field);
      for (const c of corrections) if (touched.includes(c.field)) e.overrides.push({ week: t.week, correction: c.id });
    }
  }

  /** Would this rule, on top of the other live rules, have turned past outputs into what operators accepted? Support
   * counts over the customer's whole history (rare rules need it); breaks count only over the recent window, so a rule
   * that changed last month is judged by what operators accept now. */
  replay(rule: Rule, week: number, skipSlot?: string): ReplayResult {
    const all = this.history.get(rule.scope.customer) ?? [];
    let explains = 0, recentExplains = 0, breaks = 0, tasks = 0;
    const others = this.activeEntries(rule.scope.customer).filter((e) => e.slot !== (skipSlot ?? slot(rule))).map((e) => e.rule);
    for (const d of all) {
      if (!inScope(rule, d.task)) continue;
      const recent = d.week > week - this.cfg.replayWeeks;
      tasks += recent ? 1 : 0;
      const base = apply(others, d.task);
      const withRule = apply([...others, rule], d.task);
      const changed = diff(base, withRule);
      if (!changed.length) continue;
      const ok = changed.every((c) => JSON.stringify((d.accepted as any)[c.field]) === JSON.stringify((withRule as any)[c.field]));
      if (ok) { explains += 1; recentExplains += recent ? 1 : 0; } else if (recent) breaks += 1;
    }
    const n = recentExplains + breaks;
    return { explains, breaks, tasks, precision: n ? recentExplains / n : 1, scope: rule.scope };
  }

  private passes(r: ReplayResult, e: Entry): boolean {
    const stated = e.sources.some((s) => s.type === "email");
    return r.precision >= this.cfg.minPrecision && (r.explains >= this.cfg.minExplains || (stated && r.breaks === 0));
  }

  /** Narrower scopes worth trying when a customer-wide candidate fails: where its evidence came from. */
  private narrower(e: Entry): Rule[] {
    const s = e.rule.scope;
    if (s.consignee || s.mode) return [];
    const appt = ["no_delivery_day", "delivery_window"].includes(e.rule.body.kind);
    const keys = [...new Set(e.sources.map((x) => (appt ? x.consignee : x.mode)).filter(Boolean) as string[])];
    return keys.map((k) => ({ ...e.rule, scope: { ...s, ...(appt ? { consignee: k } : { mode: k as Rule["scope"]["mode"] }) } }));
  }

  private activate(e: Entry, week: number, why: string): void {
    for (const o of this.activeEntries(e.rule.scope.customer)) {
      if (o.slot === e.slot && o.key !== e.key) {
        o.status = "superseded"; o.endedWeek = week; this.conflicts += 1;
        o.log.push({ week, what: "superseded", detail: `by ${describe(e.rule)}` });
      }
    }
    e.status = "active"; e.activatedWeek = week; e.overrides = [];
    e.log.push({ week, what: "activated", detail: why });
  }

  /** End of a week: retire rules operators keep undoing, then decide which candidates go live. */
  step(week: number): void {
    if (this.cfg.staleness) {
      for (const e of this.entries.values()) {
        if (e.status !== "active") continue;
        const recent = e.overrides.filter((o) => o.week > week - this.cfg.windowWeeks);
        if (recent.length >= this.cfg.overrides) {
          e.status = "retired"; e.endedWeek = week;
          e.log.push({ week, what: "retired", detail: `operators undid it ${recent.length} times in ${this.cfg.windowWeeks} weeks` });
        }
      }
    }
    for (const e of [...this.entries.values()]) {
      if (e.status !== "candidate" || (e.rule.until !== undefined && e.rule.until < week)) continue;
      if (!this.cfg.replay) { this.activate(e, week, "first evidence"); continue; }
      const r = this.replay(e.rule, week);
      e.replay = r;
      if (this.passes(r, e)) { this.activate(e, week, `replay: ${r.explains} of ${r.explains + r.breaks} recent outputs explained`); continue; }
      if (this.cfg.scopeRefine && r.breaks > 0) {
        const tries = this.narrower(e).map((rule) => ({ rule, r: this.replay(rule, week, e.slot) })).filter((x) => this.passes(x.r, e))
          .sort((a, b) => b.r.explains - a.r.explains);
        if (tries[0]) {
          const narrowed = this.addEvidence(tries[0].rule, { type: "correction", id: `narrowed:${e.id}`, week });
          narrowed.sources = [...e.sources];
          narrowed.replay = tries[0].r;
          e.status = "rejected"; e.endedWeek = week;
          e.log.push({ week, what: "narrowed", detail: describe(tries[0].rule) });
          this.activate(narrowed, week, `narrowed scope; replay ${tries[0].r.explains} of ${tries[0].r.explains + tries[0].r.breaks}`);
        }
      }
    }
    for (const e of this.entries.values()) {
      if (e.status === "active" && e.rule.until !== undefined && e.rule.until < week) {
        e.status = "retired"; e.endedWeek = week; e.log.push({ week, what: "expired" });
      }
    }
  }

  all(): Entry[] {
    return [...this.entries.values()];
  }

  /** A person's decision on a candidate: approve makes it live now (logged with who), reject closes it. */
  decide(id: string, approve: boolean, actor: string, week: number): Entry | undefined {
    const e = this.all().find((x) => x.id === id);
    if (!e || e.status !== "candidate") return undefined;
    if (approve) this.activate(e, week, `approved by ${actor}`);
    else { e.status = "rejected"; e.endedWeek = week; e.log.push({ week, what: "rejected", detail: `by ${actor}` }); }
    return e;
  }

  snapshot(): Snapshot {
    return { entries: this.all(), history: [...this.history.entries()], conflicts: this.conflicts };
  }

  static from(cfg: MemoryConfig, s?: Snapshot | null): RuleMemory {
    const m = new RuleMemory(cfg);
    if (s) {
      for (const e of s.entries) m.entries.set(e.key, e);
      for (const [k, v] of s.history) m.history.set(k, v);
      m.conflicts = s.conflicts;
    }
    return m;
  }
}
