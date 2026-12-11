/**
 * Claude as the proposer: one correction or one email in, rule candidates out, through the Anthropic Messages API with
 * a cached system prompt. Its answer is parsed and validated (validRule); nothing it says goes live without replay.
 */
import type { Correction, Email, Rule } from "../domain/types";
import { type Proposer, validRule } from "./proposer";

export const PROMPT_VERSION = "propose-v2";
const SYSTEM = `You maintain a freight forwarder's memory of each customer's unwritten rules. Given one operator correction
(a field of a delivery appointment or invoice that an operator changed, with before/after and context) or one customer
email, propose the rules it suggests. Use only these kinds: no_delivery_day {day 0-6, Monday=0}, delivery_window {start,
end hours}, invoice_day {day}, merge_lines {codes [two charge codes], label}, rename_line {code, label}, currency {"EUR"},
po_hold {}. Scope: always the customer; add consignee or mode only if the evidence says the rule is limited to it. Add
"until" (week number) only if an email says the rule is temporary. Answer JSON only:
{"rules": [{"body": {...}, "scope": {"consignee"?: string, "mode"?: string}, "until"?: number}]}. One correction may be a
one-off; propose the rule anyway, the platform checks it against history.`;

export class ClaudeProposer implements Proposer {
  constructor(private model = process.env.CRM_MODEL ?? "claude-sonnet-4-5", private key = process.env.ANTHROPIC_API_KEY ?? "") {}

  private async ask(customer: string, content: string): Promise<Rule[]> {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": this.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, max_tokens: 800, system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content }] }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    return parseRules(data.content.map((c) => c.text ?? "").join(""), customer);
  }

  fromCorrection(c: Correction) {
    return this.ask(c.customer, `Correction: ${JSON.stringify(c)}`);
  }
  fromEmail(e: Email) {
    return this.ask(e.customer, `Email from the customer (week ${e.week}): ${e.text}`);
  }
}

export function parseRules(text: string, customer: string): Rule[] {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) return [];
  try {
    const data = JSON.parse(text.slice(a, b + 1));
    return (Array.isArray(data.rules) ? data.rules : []).map((r: unknown) => validRule(r, customer)).filter(Boolean) as Rule[];
  } catch {
    return [];
  }
}
