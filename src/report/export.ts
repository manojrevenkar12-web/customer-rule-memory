/** Write the console's data file from results/. The console never computes a number itself. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LABEL, NOTE, ORDER } from "./readme";

export function exportData(root: string): void {
  const res = resolve(root, "results");
  const split = existsSync(resolve(res, "heldout.json")) ? "heldout" : "dev";
  const r = JSON.parse(readFileSync(resolve(res, `${split}.json`), "utf8"));
  const cl = existsSync(resolve(res, `claims-${split}.json`)) ? JSON.parse(readFileSync(resolve(res, `claims-${split}.json`), "utf8")) : { claims: [], held: 0, total: 0 };
  const data = {
    split, weeks: r.weeks, customers: r.customers, lead: "platform",
    designs: ORDER.map((k) => ({ id: k, label: LABEL[k], note: NOTE[k] ?? "The platform with this one part changed.", ...r.designs[k], late: r.late[k] })),
    weekly: Array.from({ length: r.weeks }, (_, i) => ({ week: i, ...Object.fromEntries(ORDER.map((k) => [k, r.weeks_by_design[k][i]])) })),
    examples: r.examples, customerNames: r.customer_names, derived: r.derived, claims: cl.claims, held: cl.held, total: cl.total,
  };
  mkdirSync(resolve(root, "public/data"), { recursive: true });
  writeFileSync(resolve(root, "public/data/results.json"), JSON.stringify(data, null, 1) + "\n");
}
