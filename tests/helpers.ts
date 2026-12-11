import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import type { MemoryConfig } from "../src/platform/memory";
import type { AppointmentTask, InvoiceTask } from "../src/domain/types";

export const ROOT = resolve(__dirname, "..");
export const load = (n: string) => parse(readFileSync(resolve(ROOT, `configs/${n}.yml`), "utf8"));
export const CFG: MemoryConfig = { replay: true, scopeRefine: true, staleness: true, replayWeeks: 3, minExplains: 2, minPrecision: 0.9, overrides: 2, windowWeeks: 2 };

let n = 0;
export const appt = (over: Partial<AppointmentTask> = {}): AppointmentTask =>
  ({ kind: "appointment", id: `t${++n}`, customer: "c1", consignee: "DC Venlo", mode: "ocean", week: 0, eta: 4, ...over });
export const inv = (over: Partial<InvoiceTask> = {}): InvoiceTask =>
  ({ kind: "invoice", id: `t${++n}`, customer: "c1", consignee: "DC Venlo", mode: "ocean", week: 0, po: "PO-1", delivered: 1,
     charges: [{ code: "FRT", amount: 1000 }, { code: "THC", amount: 200 }], ...over });
