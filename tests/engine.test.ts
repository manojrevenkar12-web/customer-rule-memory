import { describe, expect, it } from "vitest";
import { apply, defaultOutput, diff, inScope, same } from "../src/domain/engine";
import { ruleKey, slot, type Rule } from "../src/domain/types";
import { appt, inv } from "./helpers";

const noFri: Rule = { body: { kind: "no_delivery_day", day: 4 }, scope: { customer: "c1" } };

describe("engine", () => {
  it("leaves the default alone when no rule applies", () => {
    const t = appt();
    expect(same(apply([], t), defaultOutput(t))).toBe(true);
  });

  it("moves a delivery off a forbidden day", () => {
    const t = appt({ eta: 4 });
    const out = apply([noFri], t);
    expect(out.kind === "appointment" && out.day).not.toBe(4);
  });

  it("scopes a rule to its consignee and mode", () => {
    const r: Rule = { body: { kind: "no_delivery_day", day: 4 }, scope: { customer: "c1", consignee: "DC Venlo", mode: "air" } };
    expect(inScope(r, appt({ mode: "air" }))).toBe(true);
    expect(inScope(r, appt({ mode: "ocean" }))).toBe(false);
    expect(inScope(r, appt({ customer: "c2", mode: "air" }))).toBe(false);
  });

  it("does not apply an expired rule", () => {
    const r: Rule = { ...noFri, until: 2 };
    expect(inScope(r, appt({ week: 1 }))).toBe(true);
    expect(inScope(r, appt({ week: 3 }))).toBe(false);
  });

  it("converts the invoice currency and merges lines", () => {
    const rules: Rule[] = [{ body: { kind: "currency", currency: "EUR" }, scope: { customer: "c1" } },
      { body: { kind: "merge_lines", codes: ["FRT", "THC"], label: "Freight all-in" }, scope: { customer: "c1" } }];
    const out = apply(rules, inv());
    expect(out.kind).toBe("invoice");
    if (out.kind !== "invoice") return;
    expect(out.currency).toBe("EUR");
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0]!.label).toBe("Freight all-in");
  });

  it("reports field-level differences", () => {
    const t = appt({ eta: 4 });
    const d = diff(defaultOutput(t), apply([noFri], t));
    expect(d.map((x) => x.field)).toContain("day");
  });

  it("keys rules by content and slots by what they decide", () => {
    const a: Rule = { body: { kind: "merge_lines", codes: ["THC", "FRT"].sort() as [string, string], label: "X" }, scope: { customer: "c1" } };
    const b: Rule = { body: { kind: "merge_lines", codes: ["FRT", "THC"], label: "X" }, scope: { customer: "c1" } };
    expect(ruleKey(a)).toBe(ruleKey(b));
    const w1: Rule = { body: { kind: "delivery_window", start: 7, end: 11 }, scope: { customer: "c1" } };
    const w2: Rule = { body: { kind: "delivery_window", start: 9, end: 13 }, scope: { customer: "c1" } };
    expect(slot(w1)).toBe(slot(w2));
    expect(ruleKey(w1)).not.toBe(ruleKey(w2));
  });
});
