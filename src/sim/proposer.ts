/**
 * The simulated proposing model: turns one correction or one email into rule candidates, as an LLM would. It reads the
 * truth only to decide when it slips (too broad a scope, a wrong setting, a misread email), keyed so every design meets
 * the same slips.
 */
import { type Correction, type Email, type InvoiceLine, type Rule, type RuleBody } from "../domain/types";
import { u } from "../lib/keyed";
import { type Customer, emailText } from "../world/customers";

export interface ModelProfile { overscope: number; wrong_param: number; email_misread: number; notes_follow: number }

function bodiesFrom(c: Correction): RuleBody[] {
  if (c.field === "day") return [{ kind: "no_delivery_day", day: c.before as number }];
  if (c.field === "window") { const [start, end] = c.after as [number, number]; return [{ kind: "delivery_window", start, end }]; }
  if (c.field === "sendDay") return [{ kind: "invoice_day", day: c.after as number }];
  if (c.field === "currency") return [{ kind: "currency", currency: "EUR" }];
  if (c.field === "hold") return c.after ? [{ kind: "po_hold" }] : [];
  if (c.field === "lines") {
    const before = c.before as InvoiceLine[], after = c.after as InvoiceLine[];
    const out: RuleBody[] = [];
    for (const l of after) {
      if (l.codes.length === 2) out.push({ kind: "merge_lines", codes: [...l.codes].sort() as [string, string], label: l.label });
      else {
        const was = before.find((b) => b.codes.length === 1 && b.codes[0] === l.codes[0]);
        if (was && was.label !== l.label) out.push({ kind: "rename_line", code: l.codes[0]!, label: l.label });
      }
    }
    return out;
  }
  return [];
}

function shift(b: RuleBody): RuleBody {
  if (b.kind === "no_delivery_day" || b.kind === "invoice_day") return { ...b, day: (b.day + 1) % 5 };
  if (b.kind === "delivery_window") return { ...b, start: b.start + 1, end: b.end + 1 };
  return b;
}

export class SimProposer {
  constructor(private cust: Customer, private p: ModelProfile, private seed: number) {}

  fromCorrection(c: Correction): Rule[] {
    return bodiesFrom(c).map((b, i) => {
      const truth = this.cust.rules.find((r) => JSON.stringify(r.body) === JSON.stringify(b));
      const broad = !truth || u(this.seed, c.id, i, "overscope") < this.p.overscope;
      const body = u(this.seed, c.id, i, "param") < this.p.wrong_param ? shift(b) : b;
      return { body, scope: broad ? { customer: c.customer } : { ...truth!.scope } };
    });
  }

  fromEmail(e: Email): Rule[] {
    const truth = this.cust.rules.find((r) => r.emailed && emailText(this.cust, r) === e.text);
    if (!truth) return [];
    const misread = u(this.seed, e.id, "misread") < this.p.email_misread;
    return [{ body: misread ? shift(truth.body) : truth.body, scope: { ...truth.scope }, ...(truth.temporary && truth.to !== undefined ? { until: truth.to - 1 } : {}) }];
  }
}
