"use client";
import { useJson } from "@/shared/useJson";
import { Empty, ErrorState, Loading } from "@/shared/ui/states";
import { one, pct } from "@/shared/format";
import { ClaimsList } from "./ClaimsList";
import { DesignsTable } from "./DesignsTable";
import { RuleLedger } from "./RuleLedger";
import { RuleStory } from "./RuleStory";
import { pickStory } from "./story";
import type { Results } from "./types";
import { WeeklyChart } from "./WeeklyChart";
import s from "./ResultsPage.module.css";

export function ResultsPage({ url = "/data/results.json" }: { url?: string }) {
  const r = useJson<Results>(url);
  if (r.state === "loading") return <Loading lines={6} label="Loading study results" />;
  if (r.state === "error") return <ErrorState title="The study results did not load" detail={`${r.message}. Run npm run crm -- export to write them.`} onRetry={r.retry} />;
  const d = r.data;
  if (!d.designs.length) return <Empty title="No study results yet" detail="Run npm run crm -- dev, then npm run crm -- export." />;
  const by = Object.fromEntries(d.designs.map((x) => [x.id, x]));
  const lead = by[d.lead]!, none = by.no_memory!, manual = by.manual_config!, notes = by.notes_memory!;
  const story = pickStory(d.examples);
  const who = story[0] ? d.customerNames[story[0].customer] ?? story[0].customer : "";
  return (
    <>
      <h1 className={s.title}>Shippers' unwritten rules, learned from the edits operators make</h1>
      <p className={s.intro}>
        No Friday deliveries at one DC, customs and docs on one invoice line, invoices in euros: every shipper has rules like these, and most
        are never written down. The memory turns each operator edit and customer email into a candidate rule, checks it against the work
        operators already accepted, and only then lets the agent use it.
      </p>
      {story.length > 0 && <RuleStory rules={story} weeks={d.weeks} customer={who} />}

      <section aria-labelledby="h-edits">
        <h2 id="h-edits">Operators edit far less</h2>
        <p className="lede">
          In the last four weeks operators edited {one(lead.late.edits_per_100)} outputs per 100 tasks with rule memory, against {one(none.late.edits_per_100)} with
          no memory and {one(manual.late.edits_per_100)} when people configure rules from customers' emails by hand. Notes in the prompt
          cut edits to {one(notes.late.edits_per_100)} but made {notes.harm} outputs wrong that would otherwise have been right; rule memory made {lead.harm}.
          {" "}{pct(lead.late.right_first_time)} of outputs were right first time.
        </p>
        <WeeklyChart weekly={d.weekly} />
      </section>

      <section aria-labelledby="h-designs">
        <h2 id="h-designs">Seven designs, the same customers and the same luck</h2>
        <p className="lede">{d.customers} simulated shippers over {d.weeks} weeks, {lead.tasks.toLocaleString("en-GB")} tasks per design. Every design meets the same tasks, the same
          operator slips and the same model mistakes, so the differences come from the design. These are the {d.split === "heldout" ? "held-out" : "dev"} results.</p>
        <DesignsTable designs={d.designs} lead={d.lead} />
      </section>

      <section aria-labelledby="h-ledger">
        <h2 id="h-ledger">Every rule says where it came from</h2>
        <p className="lede">A sample of rules from the rule-memory run, with the correction or email behind each, what replay found, and what happened to it.</p>
        <RuleLedger examples={d.examples} names={d.customerNames} />
      </section>

      <section aria-labelledby="h-claims">
        <h2 id="h-claims">{d.held} of {d.total} pre-registered claims held</h2>
        <p className="lede">Claims were written and locked before the {d.split === "heldout" ? "held-out weeks were run, once" : "held-out run"}. A failed claim stays failed.</p>
        <ClaimsList claims={d.claims} />
      </section>
    </>
  );
}
