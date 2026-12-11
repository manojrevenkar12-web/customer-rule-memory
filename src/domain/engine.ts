/** The rule engine: the default output for a task, and what a set of rules does to it. Pure and deterministic. */
import { LABELS, type Appointment, type Invoice, type Output, type Rule, type Task } from "./types";

export const EUR_PER_USD = 0.92;

export function defaultOutput(t: Task): Output {
  if (t.kind === "appointment") return { kind: "appointment", day: t.eta, window: [8, 16] };
  return { kind: "invoice", lines: t.charges.map((c) => ({ label: LABELS[c.code] ?? c.code, codes: [c.code], amount: c.amount })),
    currency: "USD", sendDay: (t.delivered + 1) % 7, hold: false };
}

export function inScope(r: Rule, t: Task): boolean {
  const s = r.scope;
  return s.customer === t.customer && (!s.consignee || s.consignee === t.consignee) && (!s.mode || s.mode === t.mode)
    && (r.until === undefined || t.week <= r.until);
}

function applyOne(r: Rule, t: Task, o: Output): Output {
  const b = r.body;
  if (o.kind === "appointment" && t.kind === "appointment") {
    const a: Appointment = { ...o, window: [...o.window] as [number, number] };
    if (b.kind === "no_delivery_day" && a.day === b.day) a.day = (a.day + 1) % 7;
    if (b.kind === "delivery_window") a.window = [b.start, b.end];
    return a;
  }
  if (o.kind === "invoice" && t.kind === "invoice") {
    const inv: Invoice = { ...o, lines: o.lines.map((l) => ({ ...l, codes: [...l.codes] })) };
    if (b.kind === "invoice_day") inv.sendDay = b.day;
    if (b.kind === "currency" && inv.currency === "USD") {
      inv.currency = "EUR";
      inv.lines = inv.lines.map((l) => ({ ...l, amount: Math.round(l.amount * EUR_PER_USD * 100) / 100 }));
    }
    if (b.kind === "po_hold") inv.hold = t.po === null;
    if (b.kind === "rename_line") inv.lines = inv.lines.map((l) => (l.codes.length === 1 && l.codes[0] === b.code ? { ...l, label: b.label } : l));
    if (b.kind === "merge_lines") {
      const hit = inv.lines.filter((l) => l.codes.some((c) => b.codes.includes(c as never)));
      if (hit.length === 2) {
        const merged = { label: b.label, codes: hit.flatMap((l) => l.codes).sort(), amount: Math.round(hit.reduce((s, l) => s + l.amount, 0) * 100) / 100 };
        const at = inv.lines.indexOf(hit[0]!);
        inv.lines = inv.lines.filter((l) => !hit.includes(l));
        inv.lines.splice(at, 0, merged);
      }
    }
    return inv;
  }
  return o;
}

/** Rules apply in a fixed order (currency before labels, merges before renames), most specific scope last so it wins. */
const ORDER = ["currency", "merge_lines", "rename_line", "invoice_day", "po_hold", "no_delivery_day", "delivery_window"];
const specificity = (r: Rule) => (r.scope.consignee ? 2 : 0) + (r.scope.mode ? 1 : 0);

export function apply(rules: Rule[], t: Task, base: Output = defaultOutput(t)): Output {
  const live = rules.filter((r) => inScope(r, t)).sort((a, b) => ORDER.indexOf(a.body.kind) - ORDER.indexOf(b.body.kind) || specificity(a) - specificity(b));
  return live.reduce((o, r) => applyOne(r, t, o), base);
}

/** Field-level differences between two outputs: what an operator would have to edit. */
export function diff(a: Output, b: Output): { field: string; before: unknown; after: unknown }[] {
  const out: { field: string; before: unknown; after: unknown }[] = [];
  if (a.kind === "appointment" && b.kind === "appointment") {
    if (a.day !== b.day) out.push({ field: "day", before: a.day, after: b.day });
    if (a.window[0] !== b.window[0] || a.window[1] !== b.window[1]) out.push({ field: "window", before: a.window, after: b.window });
  }
  if (a.kind === "invoice" && b.kind === "invoice") {
    if (a.sendDay !== b.sendDay) out.push({ field: "sendDay", before: a.sendDay, after: b.sendDay });
    if (a.currency !== b.currency) out.push({ field: "currency", before: a.currency, after: b.currency });
    if (a.hold !== b.hold) out.push({ field: "hold", before: a.hold, after: b.hold });
    const la = JSON.stringify(a.lines.map((l) => [l.label, l.codes])), lb = JSON.stringify(b.lines.map((l) => [l.label, l.codes]));
    if (la !== lb) out.push({ field: "lines", before: a.lines.map((l) => ({ label: l.label, codes: l.codes })), after: b.lines.map((l) => ({ label: l.label, codes: l.codes })) });
  }
  return out;
}

export const same = (a: Output, b: Output) => diff(a, b).length === 0;
