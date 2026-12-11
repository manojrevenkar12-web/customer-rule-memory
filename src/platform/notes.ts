/**
 * The common alternative: free-text notes about each customer, appended from every correction and email and put in
 * the agent's prompt. No types, no scope checks, no replay, nothing is ever removed; the agent applies a relevant note
 * most of the time. Modelled as the notes' rules applied with a keyed probability.
 */
import { apply, inScope } from "../domain/engine";
import { slot, type Output, type Rule, type Task } from "../domain/types";
import { u } from "../lib/keyed";

export class NotesMemory {
  private notes: { rule: Rule; week: number }[] = [];
  constructor(private follow: number, private seed: number) {}
  add(rule: Rule, week: number): void {
    this.notes.push({ rule, week });
  }
  output(t: Task): Output {
    const latest = new Map<string, Rule>();
    for (const n of this.notes) if (n.rule.scope.customer === t.customer) latest.set(slot(n.rule), n.rule);
    const used = [...latest.values()].filter((r, i) => inScope(r, t) && u(this.seed, t.id, "note", i, slot(r)) < this.follow);
    return apply(used, t);
  }
  count(): number {
    return this.notes.length;
  }
}
