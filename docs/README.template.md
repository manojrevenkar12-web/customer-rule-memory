# customer-rule-memory

**Shippers' unwritten rules, learned from the edits operators make, checked against accepted work before the agent uses them, and retired when they change.**

A freight forwarder's agents draft delivery appointments and invoices for thousands of shippers. Each shipper has rules nobody wrote down: no Friday deliveries at one DC, a 7:00–11:00 window at another, customs and docs on one invoice line, invoices in euros, hold anything without a PO number. Today those rules live in operators' heads and in old emails, so operators correct the same thing every week, and an agent that "remembers" by stuffing notes into its prompt gets some right and quietly breaks others.

This repository is a memory for those rules, and a study of whether it pays:

- **Typed rules with scope and provenance.** A rule is a small language (`no_delivery_day`, `delivery_window`, `invoice_day`, `merge_lines`, `rename_line`, `currency`, `po_hold`) scoped to a customer, and optionally a consignee or a mode, with an optional end week. Every rule keeps the corrections and emails it came from.
- **Replay before it goes live.** A model (Claude in production, a simulated model with realistic slips in the study) turns one correction or one email into candidate rules. A candidate is applied to the customer's past tasks on top of the live rules; it goes live only if it reproduces what operators accepted (≥ 2 explained outputs, ≥ 90% precision on the last three weeks), or if the customer stated it in an email and nothing contradicts it.
- **Scope narrowing.** When a customer-wide guess breaks accepted work, the memory tries the consignee or mode its evidence came from.
- **Retirement, supersession and expiry.** A live rule that operators undo twice in two weeks is retired. A new rule for the same slot supersedes the old one. A temporary rule expires.
- **People stay in charge.** Operators can approve or reject a waiting rule from the console; the decision and who made it go into the rule's log.

It runs as Temporal workflows (a task workflow that produces an output, waits for the operator's review and learns from it; a per-customer workflow that runs the weekly replay step), stores memory in Postgres with optimistic concurrency and an append-only event table, and has a Next.js console.

## Results ({{split}})

{{run_note}} {{customers}} simulated shippers over {{weeks}} weeks, {{tasks}} tasks per design. Every design meets the same tasks, the same operator slips and the same model mistakes (keyed randomness), so differences come from the design.

| Design | Edits per 100 tasks, last 4 weeks | Right first time, last 4 weeks | Operator hours, last 4 weeks | Wrong outputs sent | Made wrong by memory | Rules learned |
|---|---:|---:|---:|---:|---:|---:|
{{table}}

*Made wrong by memory* counts outputs that would have been right with no memory and were wrong with it. *Rules learned* counts the customers' real rules that mattered at least three times.

![Operator edits per 100 tasks, week by week](docs/charts/weeks.svg)

![Operator edits per 100 tasks, last four weeks](docs/charts/edits.svg)

![Outputs the memory made wrong](docs/charts/harm.svg)

What the numbers say:

- **Operators edit {{e_cut}} less.** {{e_l}} edits per 100 tasks in the last four weeks, against {{e_n}} with no memory: {{h_cut}} fewer operator hours. {{rft_l}} of outputs are right first time, against {{rft_n}}.
- **Learning beats configuring by hand.** People who read customers' emails and configure the rule a week later get to {{e_m}}; the memory needs {{m_cut}} fewer edits, because most rules are never written down.
- **Fewer mistakes reach customers.** {{err_l}} wrong outputs went out, against {{err_n}} with no memory ({{err_cut}} fewer).
- **Replay is what makes it safe.** Activating every proposal on first evidence made {{harm_nr}} outputs wrong that would have been right; free-text notes in the prompt made {{harm_notes}}, and still needed {{e_notes}} edits per 100. The memory made {{harm_l}}.
- **Retirement did not pay on held-out.** Without retiring rules operators keep undoing, harm was {{harm_ns}} against {{harm_l}}, and edits were slightly lower; see the findings below.
- **It learns fast.** {{learned}} of the real rules that mattered were learned, with a median of {{lag}} week from the rule's start.

## Pre-registered claims: {{held}} held

Written in `configs/claims.yml` and locked by hash before the held-out run.

{{claims}}

Findings from the claims:

{{findings}}

What the two failures mean is written up in [docs/adr/0004-heldout-findings.md](docs/adr/0004-heldout-findings.md) and [HELDOUT_LOG.md](HELDOUT_LOG.md). The claims were not changed.

## Limits

- **Everything is simulated.** The shippers, their rules, operators and the model's slips come from `configs/world.yml`. The model slips are set, not measured: it over-generalises scope 60% of the time, picks a wrong parameter 8%, misreads an email 10%. The study shows what the design does with those slips, not how often Claude makes them.
- **The first week has no memory.** It learns from corrections, so someone has to make them: {{w0_l}} edits per 100 in week 1, against {{w0_n}}.
- **Rare rules go unlearned.** {{never}} real rules that mattered were never learned, mostly scoped rules that came up only a few times. Two pieces of agreeing evidence is the bar; lowering it raises harm.
- **Some wrong rules stay live.** {{wrong_active}} live rules at the end differ from the customer's real rule, mostly in scope, and behave the same on every task seen so far. Replay cannot tell them apart until a task does.
- **Scope narrowing mattered more than expected.** Without it, {{e_ns}} edits per 100 against {{e_l}}: more than the 10% the limit claim allowed.
- **The console runs the simulated proposer.** The Claude proposer (`src/platform/llm.ts`) is wired into the Temporal worker and validated by tests on its parser, not run in CI.

## Designs

{{designs}}

## Run it

```bash
npm ci
npm test                       # vitest: engine, memory, store, service, study discipline, components
npm run crm -- dev             # the study on dev seeds (about {{seconds}} s), results/dev.json
npm run crm -- claims          # check the claims on dev
npm run crm -- readme && npm run crm -- export   # regenerate README.md, docs/charts, public/data/results.json
npm run dev                    # console on http://localhost:3000 (study results; memory console at /console)

# Production pieces
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=pg postgres:16
DATABASE_URL=postgres://postgres:pg@localhost:5432/postgres npm test     # runs the Postgres store test too
temporal server start-dev &
DATABASE_URL=... ANTHROPIC_API_KEY=... npm run worker                     # Temporal worker with Claude as proposer
TEMPORAL_TEST=1 npm test                                                 # runs the Temporal workflow tests
```

## Repository

| Path | What it is |
|---|---|
| `src/domain` | Tasks, outputs, the rule language and the engine that applies rules |
| `src/platform` | Rule memory (replay, scope, retirement, supersession, expiry, decisions), stores, the memory service, the Claude proposer |
| `src/temporal` | Task and customer-memory workflows, activities, worker |
| `src/world`, `src/sim` | The simulated shippers and operators, the simulated model, the baselines, the live demo |
| `src/study`, `src/report` | The study, claims, reproduction check, README and console data |
| `app`, `features`, `shared` | Next.js console: study results and the memory console; tokens in `shared/tokens.ts` |
| `db/schema.sql` | Postgres schema: memory snapshot per customer, append-only rule events |
| `docs/adr`, `HELDOUT_LOG.md` | Decisions and the record of the held-out run |

Every CI run builds the console, drives it in a browser and attaches screenshots as the `screens` artifact.

README.md is generated from `docs/README.template.md`; do not edit it by hand.
