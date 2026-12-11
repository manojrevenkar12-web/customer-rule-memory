/**
 * crm: run the study.
 *   dev | claims | lock | heldout | readme | export | reproduce <committed.json>
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { evaluate } from "./study/claims";
import { check } from "./study/reproduce";
import { runSplit } from "./study/run";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export let RES = resolve(ROOT, "results");
export function setResults(dir: string) { RES = dir; }

const load = (name: string) => parse(readFileSync(resolve(ROOT, `configs/${name}.yml`), "utf8"));
const write = (p: string, d: unknown) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(d, null, 1) + "\n"); };
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 16);

function report(split: string): number {
  const r = JSON.parse(readFileSync(resolve(RES, `${split}.json`), "utf8"));
  const ev = evaluate(r, load("claims").claims);
  const held = ev.filter((e) => e.holds).length;
  write(resolve(RES, `claims-${split}.json`), { split, held, total: ev.length, claims: ev });
  for (const e of ev) console.log(`${e.holds ? "HOLDS" : "FAILS"} ${e.id}  ${e.checks.map((c) => `${c.lhs} ${c.op} ${c.rhs}`).join("; ")}`);
  console.log(`${held}/${ev.length} claims hold on ${split}`);
  return held === ev.length ? 0 : 1;
}

const lockRecord = () => ({ claims: sha(resolve(ROOT, "configs/claims.yml")), dev: sha(resolve(RES, "dev.json")) });

export async function main(argv: string[]): Promise<number> {
  const [cmd, arg] = argv;
  if (cmd === "dev") {
    const r = runSplit(load("world"), load("platform"), "dev");
    write(resolve(RES, "dev.json"), r);
    console.log(`dev: ${r.weeks} weeks, ${r.customers} customers, ${r.designs.platform.tasks} tasks a design, ${r.seconds} s`);
    return 0;
  }
  if (cmd === "claims") return report("dev");
  if (cmd === "lock") {
    if (existsSync(resolve(RES, "heldout.json"))) { console.log("held-out results exist; the lock cannot move"); return 1; }
    if (report("dev")) { console.log("refusing to lock: not every claim holds on dev"); return 1; }
    write(resolve(RES, "heldout.lock"), lockRecord());
    console.log("locked:", lockRecord());
    return 0;
  }
  if (cmd === "heldout") {
    const lock = resolve(RES, "heldout.lock");
    if (!existsSync(lock)) { console.log("run `crm lock` first"); return 1; }
    if (existsSync(resolve(RES, "heldout.json"))) { console.log("the held-out weeks have been run once already"); return 1; }
    if (readFileSync(lock, "utf8").trim() !== JSON.stringify(lockRecord(), null, 1)) { console.log("claims or dev results changed after the lock"); return 1; }
    const r = runSplit(load("world"), load("platform"), "heldout");
    write(resolve(RES, "heldout.json"), r);
    console.log(`held-out: ${r.weeks} weeks, ${r.seconds} s`);
    report("heldout");
    return 0;
  }
  if (cmd === "readme") { (await import("./report/readme")).render(ROOT); console.log("README.md and docs/charts regenerated"); return 0; }
  if (cmd === "export") { (await import("./report/export")).exportData(ROOT); console.log("public/data/results.json written"); return 0; }
  if (cmd === "reproduce") {
    const res = check(JSON.parse(readFileSync(arg!, "utf8")), JSON.parse(readFileSync(resolve(RES, "dev.json"), "utf8")), load("claims").claims, load("platform").reproduction);
    console.log(res.ok ? "dev study reproduced" : "DIFFERS\n" + res.problems.slice(0, 20).join("\n"));
    return res.ok ? 0 : 1;
  }
  console.log("usage: crm dev|claims|lock|heldout|readme|export|reproduce <file>");
  return 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main(process.argv.slice(2)).then((c) => process.exit(c));
