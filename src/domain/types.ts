/** The shared vocabulary: tasks the platform produces outputs for, operators' corrections, and the rule language. */

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type Mode = "ocean" | "air" | "truck";

export interface Charge { code: string; amount: number }
export interface AppointmentTask { kind: "appointment"; id: string; customer: string; consignee: string; mode: Mode; week: number; eta: number }
export interface InvoiceTask { kind: "invoice"; id: string; customer: string; consignee: string; mode: Mode; week: number; charges: Charge[]; po: string | null; delivered: number }
export type Task = AppointmentTask | InvoiceTask;

export interface Appointment { kind: "appointment"; day: number; window: [number, number] }
export interface InvoiceLine { label: string; codes: string[]; amount: number }
export interface Invoice { kind: "invoice"; lines: InvoiceLine[]; currency: "USD" | "EUR"; sendDay: number; hold: boolean }
export type Output = Appointment | Invoice;

/** One field an operator changed on an output, with the context a learner sees. */
export interface Correction {
  id: string; task: string; customer: string; consignee: string; mode: Mode; week: number;
  kind: Task["kind"]; field: string; before: unknown; after: unknown;
}

export interface Email { id: string; customer: string; week: number; text: string }

export interface Scope { customer: string; consignee?: string; mode?: Mode }

export type RuleBody =
  | { kind: "no_delivery_day"; day: number }
  | { kind: "delivery_window"; start: number; end: number }
  | { kind: "invoice_day"; day: number }
  | { kind: "merge_lines"; codes: [string, string]; label: string }
  | { kind: "rename_line"; code: string; label: string }
  | { kind: "currency"; currency: "EUR" }
  | { kind: "po_hold" };

export interface Rule { body: RuleBody; scope: Scope; until?: number }

export const LABELS: Record<string, string> = {
  OFR: "Ocean freight", THC: "Terminal handling", DOC: "Documentation fee", CUS: "Customs clearance",
  DRY: "Drayage", FSC: "Fuel surcharge", STO: "Storage", AIR: "Air freight",
};

/** Two rules that cannot both hold: the same kind and scope with a different setting. */
export function slot(r: Rule): string {
  const s = `${r.scope.customer}|${r.scope.consignee ?? "*"}|${r.scope.mode ?? "*"}`;
  const b = r.body;
  // A customer can close the dock on two days, so each no-delivery day is its own slot.
  const sub = b.kind === "merge_lines" ? b.codes.join("+") : b.kind === "rename_line" ? b.code : b.kind === "no_delivery_day" ? String(b.day) : "";
  return `${b.kind}:${sub}@${s}`;
}

export function ruleKey(r: Rule): string {
  return `${slot(r)}=${JSON.stringify(r.body)}`;
}

export function describe(r: Rule): string {
  const b = r.body;
  const where = [r.scope.consignee && `at ${r.scope.consignee}`, r.scope.mode && `for ${r.scope.mode}`].filter(Boolean).join(" ");
  const text = {
    no_delivery_day: () => `No deliveries on ${DAYS[(b as { day: number }).day]}`,
    delivery_window: () => `Deliveries only ${(b as { start: number }).start}:00–${(b as { end: number }).end}:00`,
    invoice_day: () => `Invoices only on ${DAYS[(b as { day: number }).day]}`,
    merge_lines: () => { const m = b as { codes: string[]; label: string }; return `Merge ${m.codes.join(" and ")} into "${m.label}"`; },
    rename_line: () => { const m = b as { code: string; label: string }; return `Call ${m.code} "${m.label}"`; },
    currency: () => "Invoice in EUR",
    po_hold: () => "Hold invoices without a PO number",
  }[b.kind]();
  return where ? `${text} ${where}` : text;
}
