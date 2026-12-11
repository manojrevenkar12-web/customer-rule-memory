import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseRules } from "../src/platform/llm";
import { validRule } from "../src/platform/proposer";
import { ConflictError, InMemoryRuleStore, PgRuleStore } from "../src/platform/store";
import { Demo } from "../src/sim/demo";
import { CFG, ROOT } from "./helpers";
import { RuleMemory } from "../src/platform/memory";

describe("model output is data", () => {
  it("keeps valid rules and drops the rest", () => {
    const text = `Here you go: {"rules": [
      {"body": {"kind": "no_delivery_day", "day": 4}, "scope": {"consignee": "DC Venlo"}},
      {"body": {"kind": "no_delivery_day", "day": 9}},
      {"body": {"kind": "delete_customer"}},
      {"body": {"kind": "merge_lines", "codes": ["THC", "FRT"], "label": "All-in"}, "scope": {"mode": "rail"}},
      {"body": {"kind": "delivery_window", "start": 14, "end": 9}}
    ]}`;
    const rules = parseRules(text, "c1");
    expect(rules).toHaveLength(2);
    expect(rules[0]!.scope).toEqual({ customer: "c1", consignee: "DC Venlo" });
    expect(rules[1]!.scope).toEqual({ customer: "c1" });
    expect(rules[1]!.body).toEqual({ kind: "merge_lines", codes: ["FRT", "THC"], label: "All-in" });
  });

  it("always scopes a rule to the customer it was asked about", () => {
    expect(validRule({ body: { kind: "po_hold" }, scope: { customer: "someone-else" } }, "c1")!.scope.customer).toBe("c1");
  });

  it("returns nothing for prose or broken JSON", () => {
    expect(parseRules("I am not sure.", "c1")).toEqual([]);
    expect(parseRules("{rules: [", "c1")).toEqual([]);
  });
});

describe("store", () => {
  it("refuses a write from a stale version", async () => {
    const s = new InMemoryRuleStore();
    const snap = new RuleMemory(CFG).snapshot();
    expect(await s.save("c1", snap, 0)).toBe(1);
    await expect(s.save("c1", snap, 0)).rejects.toBeInstanceOf(ConflictError);
    expect(await s.save("c1", snap, 1)).toBe(2);
    expect(await s.customers()).toEqual(["c1"]);
  });

  it.runIf(!!process.env.DATABASE_URL)("works the same on Postgres", async () => {
    const s = await PgRuleStore.connect(process.env.DATABASE_URL!);
    const c = `pg-${Date.now()}`;
    const m = new RuleMemory(CFG);
    m.addEvidence({ body: { kind: "po_hold" }, scope: { customer: c } }, { type: "email", id: "e1", week: 0 });
    m.step(0);
    expect(await s.save(c, m.snapshot(), 0)).toBe(1);
    await expect(s.save(c, m.snapshot(), 0)).rejects.toBeInstanceOf(ConflictError);
    const row = await s.load(c);
    expect(RuleMemory.from(CFG, row!.snapshot).all()[0]!.status).toBe("active");
  });
});

describe("memory service", () => {
  it("learns rules week by week and cuts operator edits", async () => {
    const d = new Demo(ROOT, new InMemoryRuleStore(), 6);
    for (let w = 0; w < 6; w++) await d.runWeek();
    const first = d.log[0]!, last = d.log.at(-1)!;
    expect(last.edits / last.tasks).toBeLessThan(first.edits / first.tasks);
    const activated = d.log.flatMap((r) => Object.values(r.changes).flatMap((c) => c.activated));
    expect(activated.length).toBeGreaterThan(0);
    const entries = await d.service.entries(d.custs[0]!.id);
    expect(entries.every((e) => e.sources.length > 0 && e.log[0]!.what === "proposed")).toBe(true);
  });
});

describe("boundaries", () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
    .flatMap((f) => (f.isDirectory() ? files(resolve(dir, f.name)) : f.name.endsWith(".ts") ? [resolve(dir, f.name)] : []));
  it("the platform never imports the simulated world or its model", () => {
    for (const f of [...files(resolve(ROOT, "src/platform")), ...files(resolve(ROOT, "src/domain")), ...files(resolve(ROOT, "src/temporal"))]) {
      const src = readFileSync(f, "utf8");
      if (f.endsWith("worker.ts")) { expect(src).not.toMatch(/from "\.\.\/world/); continue; }
      expect(src, f).not.toMatch(/from "\.\.\/(world|sim)\//);
    }
  });
  it("temporal workflows do no I/O of their own", () => {
    const src = readFileSync(resolve(ROOT, "src/temporal/workflows.ts"), "utf8");
    expect(src).not.toMatch(/node:|fetch\(|from "pg"|Math\.random|Date\.now/);
  });
});
