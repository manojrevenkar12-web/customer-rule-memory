/** The weekly work for each customer (appointments to book, invoices to send), the customers' emails, and the operators. */
import { apply, diff, defaultOutput } from "../domain/engine";
import { type Charge, type Correction, type Email, type Mode, type Output, type Task } from "../domain/types";
import { hexId, int, pick, u } from "../lib/keyed";
import { type Customer, type World, emailText, liveRules } from "./customers";

const CHARGES: Record<Mode, string[]> = { ocean: ["OFR", "THC", "DOC", "CUS", "DRY", "FSC"], air: ["AIR", "DOC", "CUS", "FSC"], truck: ["DRY", "FSC", "DOC"] };

export function tasks(w: World, seed: number, c: Customer, week: number): Task[] {
  const n = int(w.tasks_per_customer_week[0], w.tasks_per_customer_week[1], seed, c.id, week, "n");
  const out: Task[] = [];
  for (let k = 0; k < n; k++) {
    const key = [seed, c.id, week, k] as const;
    const consignee = pick(c.consignees, ...key, "con");
    const mode = pick(c.modes, ...key, "mode");
    const id = hexId("tsk", ...key);
    if (u(...key, "kind") < 0.5) out.push({ kind: "appointment", id, customer: c.id, consignee, mode, week, eta: int(0, 4, ...key, "eta") });
    else {
      const charges: Charge[] = CHARGES[mode].filter((code, j) => j < 2 || u(...key, "chg", j) < 0.8).map((code, j) => ({ code, amount: Math.round(80 + 2400 * u(...key, "amt", j)) }));
      out.push({ kind: "invoice", id, customer: c.id, consignee, mode, week, charges, po: u(...key, "po") < w.missing_po ? null : `PO-${int(10000, 99999, ...key, "pon")}`,
        delivered: int(0, 4, ...key, "dlv") });
    }
  }
  return out;
}

export function emails(seed: number, c: Customer, week: number): Email[] {
  return c.rules.filter((r) => r.emailed && r.from === week).map((r, k) => ({ id: hexId("eml", seed, c.id, week, k), customer: c.id, week, text: emailText(c, r) }));
}

export interface Review { corrections: Correction[]; accepted: Output; correct: Output; minutes: number; missed: number; oneOff: boolean }

/** An operator reviews the platform's output: fixes what breaks the customer's rules (most of the time) and, rarely,
 * makes a one-off change the customer asked for that is not a rule. */
export function review(w: World, seed: number, c: Customer, t: Task, out: Output): Review {
  const correct = apply(liveRules(c, t.week), t);
  const m = w.operators.minutes;
  let minutes = m.review;
  const corrections: Correction[] = [];
  let accepted: Output = JSON.parse(JSON.stringify(out));
  let missed = 0;
  for (const d of diff(out, correct)) {
    if (u(seed, t.id, "catch", d.field) < w.operators.catch) {
      corrections.push({ id: hexId("cor", seed, t.id, d.field), task: t.id, customer: c.id, consignee: t.consignee, mode: t.mode, week: t.week, kind: t.kind, field: d.field, before: d.before, after: d.after });
      minutes += m[d.field] ?? 3;
      accepted = setField(accepted, d.field, correct);
    } else missed += 1;
  }
  let oneOff = false;
  if (corrections.length === 0 && missed === 0 && u(seed, t.id, "oneoff") < w.operators.one_off) {
    oneOff = true;
    const field = accepted.kind === "appointment" ? "day" : "sendDay";
    const before = accepted.kind === "appointment" ? accepted.day : accepted.sendDay;
    const after = (before + 1 + int(0, 2, seed, t.id, "oneoffshift")) % 5;
    accepted = accepted.kind === "appointment" ? { ...accepted, day: after } : { ...accepted, sendDay: after };
    corrections.push({ id: hexId("cor", seed, t.id, "oneoff"), task: t.id, customer: c.id, consignee: t.consignee, mode: t.mode, week: t.week, kind: t.kind, field, before, after });
    minutes += m[field];
  }
  return { corrections, accepted, correct, minutes, missed, oneOff };
}

function setField(o: Output, field: string, from: Output): Output {
  const x = JSON.parse(JSON.stringify(o));
  x[field] = JSON.parse(JSON.stringify((from as any)[field]));
  return x;
}

export const defaultFor = defaultOutput;
