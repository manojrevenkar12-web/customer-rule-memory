export interface Summary { tasks: number; right_first_time: number; edits: number; edits_per_100: number; operator_hours: number; customer_errors: number; harm: number }
export interface Design extends Summary {
  id: string; label: string; note: string; late: Summary;
  learn_weeks_median?: number | null; never_learned?: number | null; truth_rules?: number | null; wrong_rules_active?: number | null;
  statuses?: Record<string, number>;
}
export interface LogLine { week: number; what: string; detail?: string }
export interface Example {
  id: string; customer: string; rule: string; status: string;
  sources: { type: string; id: string; week: number }[];
  replay?: { explains: number; breaks: number; precision: number };
  log: LogLine[];
}
export interface ClaimCheck { path: string; op: string; lhs: number; rhs: number; ok: boolean }
export interface Claim { id: string; text: string; holds: boolean; checks: ClaimCheck[] }
export interface Results {
  split: "dev" | "heldout"; weeks: number; customers: number; lead: string;
  designs: Design[]; weekly: ({ week: number } & Record<string, Summary>)[];
  examples: Example[]; customerNames: Record<string, string>; derived: Record<string, number>;
  claims: Claim[]; held: number; total: number;
}
