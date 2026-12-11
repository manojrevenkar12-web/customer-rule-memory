import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { main, setResults } from "../src/cli";
import { evaluate } from "../src/study/claims";
import { check } from "../src/study/reproduce";
import { load, ROOT } from "./helpers";

describe("study discipline", () => {
  it("refuses the held-out run without a lock", async () => {
    const dir = mkdtempSync(join(tmpdir(), "crm-"));
    setResults(dir);
    try {
      expect(await main(["heldout"])).toBe(1);
    } finally {
      setResults(resolve(ROOT, "results"));
    }
  });

  it("refuses the held-out run when dev results changed after the lock", async () => {
    const dir = mkdtempSync(join(tmpdir(), "crm-"));
    writeFileSync(join(dir, "dev.json"), readFileSync(resolve(ROOT, "results/dev.json")));
    writeFileSync(join(dir, "heldout.lock"), JSON.stringify({ claims: "x", dev: "y" }, null, 1) + "\n");
    setResults(dir);
    try {
      expect(await main(["heldout"])).toBe(1);
    } finally {
      setResults(resolve(ROOT, "results"));
    }
  });

  it("a claim holds only if every check holds", () => {
    const r = { a: 1, b: 2 };
    const [c] = evaluate(r, [{ id: "x", text: "", checks: [{ path: "a", op: "<", ref: "b" }, { path: "b", op: "<=", value: 1 }] }]);
    expect(c!.holds).toBe(false);
    expect(c!.checks.map((k) => k.ok)).toEqual([true, false]);
  });

  it("the committed dev results still meet every claim", () => {
    const r = JSON.parse(readFileSync(resolve(ROOT, "results/dev.json"), "utf8"));
    expect(evaluate(r, load("claims").claims).filter((c) => !c.holds).map((c) => c.id)).toEqual([]);
  });

  it("reproduction compares numbers within tolerance and claim outcomes exactly", () => {
    const r = JSON.parse(readFileSync(resolve(ROOT, "results/dev.json"), "utf8"));
    const claims = load("claims").claims;
    expect(check(r, structuredClone(r), claims, { rel: 0.02, abs: 0.002 }).ok).toBe(true);
    const off = structuredClone(r);
    off.late.platform.edits_per_100 *= 3;
    expect(check(r, off, claims, { rel: 0.02, abs: 0.002 }).ok).toBe(false);
  });
});
