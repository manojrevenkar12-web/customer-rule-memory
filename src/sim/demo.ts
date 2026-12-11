/** A live demo of the memory service on a few of the study's customers: each call runs one week of work through the
 * service with simulated operators, so the console can show rules being proposed, replayed, activated and retired. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { same } from "../domain/engine";
import { MemoryService, type WeekChange } from "../platform/service";
import { type Proposer } from "../platform/proposer";
import { InMemoryRuleStore, type RuleStore } from "../platform/store";
import { type Customer, customers } from "../world/customers";
import { emails, review, tasks } from "../world/work";
import { memoryConfig } from "./run";
import { SimProposer } from "./proposer";

export class Demo {
  readonly w: any;
  readonly cfg: any;
  readonly custs: Customer[];
  readonly service: MemoryService;
  week = 0;
  log: { week: number; tasks: number; edits: number; rightFirst: number; changes: Record<string, WeekChange> }[] = [];

  constructor(root: string, store: RuleStore = new InMemoryRuleStore(), n = 6, proposer?: Proposer) {
    this.w = parse(readFileSync(resolve(root, "configs/world.yml"), "utf8"));
    this.cfg = parse(readFileSync(resolve(root, "configs/platform.yml"), "utf8"));
    this.custs = customers(this.w, this.w.seeds.dev).filter((c) => c.rules.length >= 3).slice(0, n);
    const byId = new Map(this.custs.map((c) => [c.id, new SimProposer(c, this.w.models[this.cfg.model], this.w.seeds.dev)]));
    const sim: Proposer = { fromCorrection: (c) => byId.get(c.customer)!.fromCorrection(c), fromEmail: (e) => byId.get(e.customer)!.fromEmail(e) };
    this.service = new MemoryService(store, proposer ?? sim, memoryConfig(this.cfg, this.cfg.designs[this.cfg.lead]));
  }

  async runWeek() {
    if (this.week >= this.w.weeks) return this.log[this.log.length - 1];
    const seed = this.w.seeds.dev, week = this.week;
    let n = 0, edits = 0, right = 0;
    const changes: Record<string, WeekChange> = {};
    for (const c of this.custs) {
      for (const e of emails(seed, c, week)) await this.service.email(e);
      for (const t of tasks(this.w, seed, c, week)) {
        const out = await this.service.output(t);
        const rv = review(this.w, seed, c, t, out);
        n += 1; edits += rv.corrections.length; right += same(out, rv.correct) ? 1 : 0;
        await this.service.review(t, out, rv.accepted, rv.corrections);
      }
      changes[c.id] = await this.service.endOfWeek(c.id, week);
    }
    this.week += 1;
    const row = { week, tasks: n, edits, rightFirst: right, changes };
    this.log.push(row);
    return row;
  }
}
