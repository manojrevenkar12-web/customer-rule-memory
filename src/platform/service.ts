/** The memory as a service: load a customer's memory, change it, save it with optimistic concurrency. Used by the
 * Temporal activities and the console's API routes. */
import type { Correction, Email, Output, Task } from "../domain/types";
import { type Entry, type MemoryConfig, RuleMemory } from "./memory";
import type { Proposer } from "./proposer";
import { ConflictError, type RuleStore } from "./store";

export interface WeekChange { activated: { id: string; rule: string; why: string }[]; retired: { id: string; rule: string; why: string }[] }

export class MemoryService {
  constructor(private store: RuleStore, private proposer: Proposer, private cfg: MemoryConfig) {}

  private async with<T>(customer: string, fn: (m: RuleMemory) => T, write = true): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const row = await this.store.load(customer);
      const m = RuleMemory.from(this.cfg, row?.snapshot);
      const out = fn(m);
      if (!write) return out;
      try {
        await this.store.save(customer, m.snapshot(), row?.version ?? 0);
        return out;
      } catch (e) {
        if (!(e instanceof ConflictError) || attempt >= 2) throw e;
      }
    }
  }

  output(t: Task): Promise<Output> {
    return this.with(t.customer, (m) => m.output(t), false);
  }

  /** An operator's review of one output: remember what was accepted, then learn from every edit. */
  async review(t: Task, produced: Output, accepted: Output, corrections: Correction[]): Promise<number> {
    const proposals = await Promise.all(corrections.map(async (c) => ({ c, rules: await this.proposer.fromCorrection(c) })));
    return this.with(t.customer, (m) => {
      m.record(t, produced, accepted, corrections);
      let n = 0;
      for (const { c, rules } of proposals) for (const r of rules) { m.addEvidence(r, { type: "correction", id: c.id, week: c.week, consignee: c.consignee, mode: c.mode }); n++; }
      return n;
    });
  }

  async email(e: Email): Promise<number> {
    const rules = await this.proposer.fromEmail(e);
    return this.with(e.customer, (m) => { for (const r of rules) m.addEvidence(r, { type: "email", id: e.id, week: e.week }); return rules.length; });
  }

  endOfWeek(customer: string, week: number): Promise<WeekChange> {
    return this.with(customer, (m) => {
      const before = new Map(m.all().map((e) => [e.id, e.status]));
      m.step(week);
      const change: WeekChange = { activated: [], retired: [] };
      for (const e of m.all()) {
        const was = before.get(e.id);
        const last = e.log[e.log.length - 1];
        const item = { id: e.id, rule: describeEntry(e), why: last?.detail ?? "" };
        if (e.status === "active" && was !== "active") change.activated.push(item);
        if (["retired", "superseded"].includes(e.status) && was === "active") change.retired.push(item);
      }
      return change;
    });
  }

  entries(customer: string): Promise<Entry[]> {
    return this.with(customer, (m) => m.all(), false);
  }

  decide(customer: string, id: string, approve: boolean, actor: string, week: number): Promise<Entry | undefined> {
    return this.with(customer, (m) => m.decide(id, approve, actor, week));
  }
}

import { describe as describeRule } from "../domain/types";
const describeEntry = (e: Entry) => describeRule(e.rule);
