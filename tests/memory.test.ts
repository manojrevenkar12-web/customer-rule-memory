import { describe, expect, it } from "vitest";
import { apply, defaultOutput, diff } from "../src/domain/engine";
import type { Correction, Rule, Task } from "../src/domain/types";
import { RuleMemory } from "../src/platform/memory";
import { appt, CFG } from "./helpers";

const noFri: Rule = { body: { kind: "no_delivery_day", day: 4 }, scope: { customer: "c1" } };
const noFriVenlo: Rule = { body: { kind: "no_delivery_day", day: 4 }, scope: { customer: "c1", consignee: "DC Venlo" } };

/** One task through the memory: produce, the operator accepts `truth`, the memory learns from the edits. */
function work(m: RuleMemory, t: Task, truth: Rule[], propose?: Rule) {
  const produced = m.output(t);
  const accepted = apply(truth, t);
  const corr: Correction[] = diff(produced, accepted).map((d, i) => ({ id: `${t.id}-${i}`, customer: t.customer, week: t.week, task: t.id,
    field: d.field, before: d.before, after: d.after, consignee: t.consignee, mode: t.mode } as unknown as Correction));
  m.record(t, produced, accepted, corr);
  for (const c of corr) if (propose) m.addEvidence(propose, { type: "correction", id: c.id, week: t.week, consignee: t.consignee, mode: t.mode });
  return corr.length;
}

describe("rule memory", () => {
  it("keeps a candidate out of outputs until replay has enough support", () => {
    const m = new RuleMemory(CFG);
    work(m, appt({ week: 0 }), [noFri], noFri);
    m.step(0);
    expect(m.all()[0]!.status).toBe("candidate");
    expect(m.output(appt({ week: 1 }))).toEqual(defaultOutput(appt({ week: 1 })));
    work(m, appt({ week: 1 }), [noFri], noFri);
    m.step(1);
    const e = m.all()[0]!;
    expect(e.status).toBe("active");
    expect(e.sources).toHaveLength(2);
    expect(e.log.map((l) => l.what)).toEqual(["proposed", "activated"]);
    expect(work(m, appt({ week: 2 }), [noFri])).toBe(0);
  });

  it("activates a rule a customer stated by email without waiting, if nothing contradicts it", () => {
    const m = new RuleMemory(CFG);
    m.addEvidence(noFri, { type: "email", id: "e1", week: 0 });
    m.step(0);
    expect(m.all()[0]!.status).toBe("active");
  });

  it("narrows a customer-wide guess to the consignee the evidence came from", () => {
    const m = new RuleMemory(CFG);
    // Venlo does not take Friday deliveries; Duisburg does, and operators kept Friday there.
    for (let w = 0; w < 2; w++) {
      work(m, appt({ week: w }), [noFriVenlo], noFri);
      work(m, appt({ week: w, consignee: "DC Duisburg" }), [noFriVenlo]);
    }
    m.step(1);
    const byStatus = Object.fromEntries(m.all().map((e) => [e.status, e]));
    expect(byStatus.rejected?.rule.scope.consignee).toBeUndefined();
    expect(byStatus.active?.rule.scope.consignee).toBe("DC Venlo");
    expect(work(m, appt({ week: 2, consignee: "DC Duisburg" }), [noFriVenlo])).toBe(0);
  });

  it("refuses a rule that contradicts accepted work", () => {
    const m = new RuleMemory({ ...CFG, scopeRefine: false });
    for (let w = 0; w < 2; w++) { work(m, appt({ week: w }), [noFriVenlo], noFri); work(m, appt({ week: w, consignee: "DC Duisburg" }), []); }
    m.step(1);
    expect(m.all()[0]!.status).toBe("candidate");
    expect(m.all()[0]!.replay!.breaks).toBeGreaterThan(0);
  });

  it("retires a live rule operators keep undoing", () => {
    const m = new RuleMemory(CFG);
    m.addEvidence(noFri, { type: "email", id: "e1", week: 0 });
    m.step(0);
    // the customer's dock now opens on Fridays again
    work(m, appt({ week: 1 }), []);
    work(m, appt({ week: 1 }), []);
    m.step(1);
    const e = m.all()[0]!;
    expect(e.status).toBe("retired");
    expect(e.log.at(-1)!.detail).toMatch(/undid it 2 times/);
  });

  it("supersedes the old setting when a new rule takes the same slot", () => {
    const m = new RuleMemory(CFG);
    const w1: Rule = { body: { kind: "delivery_window", start: 7, end: 11 }, scope: { customer: "c1" } };
    const w2: Rule = { body: { kind: "delivery_window", start: 9, end: 13 }, scope: { customer: "c1" } };
    m.addEvidence(w1, { type: "email", id: "e1", week: 0 }); m.step(0);
    m.addEvidence(w2, { type: "email", id: "e2", week: 3 }); m.step(3);
    expect(m.all().map((e) => e.status)).toEqual(["superseded", "active"]);
    expect(m.conflicts).toBe(1);
  });

  it("expires a temporary rule", () => {
    const m = new RuleMemory(CFG);
    m.addEvidence({ ...noFri, until: 2 }, { type: "email", id: "e1", week: 0 });
    m.step(0);
    expect(m.all()[0]!.status).toBe("active");
    m.step(3);
    expect(m.all()[0]!.status).toBe("retired");
    expect(m.all()[0]!.log.at(-1)!.what).toBe("expired");
  });

  it("takes a person's approval or rejection of a candidate, with who decided", () => {
    const m = new RuleMemory(CFG);
    const e = m.addEvidence(noFri, { type: "correction", id: "c1", week: 0 });
    expect(m.decide(e.id, true, "ops@acme", 0)?.status).toBe("active");
    expect(e.log.at(-1)!.detail).toBe("approved by ops@acme");
    const e2 = m.addEvidence(noFriVenlo, { type: "correction", id: "c2", week: 0 });
    expect(m.decide(e2.id, false, "ops@acme", 0)?.status).toBe("rejected");
    expect(m.decide("missing", true, "x", 0)).toBeUndefined();
  });

  it("round-trips through a snapshot", () => {
    const m = new RuleMemory(CFG);
    work(m, appt({ week: 0 }), [noFri], noFri); work(m, appt({ week: 1 }), [noFri], noFri); m.step(1);
    const back = RuleMemory.from(CFG, JSON.parse(JSON.stringify(m.snapshot())));
    expect(back.all()).toEqual(m.all());
    expect(back.replay(noFri, 1)).toEqual(m.replay(noFri, 1));
  });
});
