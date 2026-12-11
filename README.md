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

## Results (held-out)

The held-out customers and weeks were run once, after the claims and the dev results were locked. 80 simulated shippers over 12 weeks, 6,272 tasks per design. Every design meets the same tasks, the same operator slips and the same model mistakes (keyed randomness), so differences come from the design.

| Design | Edits per 100 tasks, last 4 weeks | Right first time, last 4 weeks | Operator hours, last 4 weeks | Wrong outputs sent | Made wrong by memory | Rules learned |
|---|---:|---:|---:|---:|---:|---:|
| No memory | 65.7 | 48% | 133 | 262 | 0 | – |
| Rules configured by hand from emails | 48.2 | 59% | 108 | 205 | 0 | – |
| Free-text notes in the prompt | 35.2 | 67% | 78 | 125 | 415 | – |
| Learned rules, no replay | 24.0 | 76% | 57 | 106 | 330 | 200 of 213 |
| Learned rules, no scope narrowing | 15.7 | 85% | 62 | 87 | 4 | 176 of 213 |
| Learned rules, never retired | 13.0 | 88% | 55 | 81 | 4 | 176 of 213 |
| **Platform (all of it)** | 14.1 | 87% | 58 | 82 | 4 | 175 of 213 |

*Made wrong by memory* counts outputs that would have been right with no memory and were wrong with it. *Rules learned* counts the customers' real rules that mattered at least three times.

![Operator edits per 100 tasks, week by week](docs/charts/weeks.svg)

![Operator edits per 100 tasks, last four weeks](docs/charts/edits.svg)

![Outputs the memory made wrong](docs/charts/harm.svg)

What the numbers say:

- **Operators edit 79% less.** 14.1 edits per 100 tasks in the last four weeks, against 65.7 with no memory: 57% fewer operator hours. 87% of outputs are right first time, against 48%.
- **Learning beats configuring by hand.** People who read customers' emails and configure the rule a week later get to 48.2; the memory needs 71% fewer edits, because most rules are never written down.
- **Fewer mistakes reach customers.** 82 wrong outputs went out, against 262 with no memory (69% fewer).
- **Replay is what makes it safe.** Activating every proposal on first evidence made 330 outputs wrong that would have been right; free-text notes in the prompt made 415, and still needed 35.2 edits per 100. The memory made 4.
- **Retirement did not pay on held-out.** Without retiring rules operators keep undoing, harm was 4 against 4, and edits were slightly lower; see the findings below.
- **It learns fast.** 175 of 213 of the real rules that mattered were learned, with a median of 1 week from the rule's start.

## Pre-registered claims: 8 of 10 held

Written in `configs/claims.yml` and locked by hash before the held-out run.

- ✅ **operators_edit_far_less**: In the last four weeks the platform needs at least 60% fewer operator edits per 100 tasks, and at least 45% fewer operator hours, than an agent with no memory.
- ✅ **learning_beats_configuring_by_hand**: In the last four weeks the platform needs at least 50% fewer edits per 100 tasks than people configuring rules from customers' emails.
- ✅ **fewer_mistakes_reach_customers**: At least 50% fewer outputs that break a customer's rule reach the customer than with no memory.
- ✅ **replay_stops_wrong_rules**: Activating every proposed rule on first evidence makes at least 10 times as many outputs wrong that would have been right with no memory.
- ✅ **notes_in_a_prompt_are_not_memory**: Free-text notes in the agent's prompt make at least 10 times the platform's harm and, in the last four weeks, at least 1.3 times its edits.
- ❌ **stale_rules_are_retired**: Without retiring rules operators keep undoing, harm is at least 1.5 times the platform's.
- ✅ **rules_are_learned_within_a_week**: Of the rules that mattered at least three times, the platform learns at least 75%, with a median of at most one week from the rule's start.
- ❌ **limit_scope_narrowing_barely_matters**: Limit: narrowing a rule's scope when replay fails changes edits by less than 10%; enough proposals come with the right scope.
- ✅ **limit_rare_rules_go_unlearned**: Limit: at least 10% of the rules that mattered are never learned, mostly rare ones that need two corrections.
- ✅ **limit_the_first_week_has_no_memory**: Limit: in the first week the platform needs at least 90% of the edits of no memory; it learns from corrections, so someone has to make them.

Findings from the claims:

- ❌ **stale_rules_are_retired**: `derived.harm_ratio_no_staleness` was 1 against >= 1.5
- ❌ **limit_scope_narrowing_barely_matters**: `late.learn_no_scope.edits_per_100` was 15.7319 against <= 15.5276

What the two failures mean is written up in [docs/adr/0004-heldout-findings.md](docs/adr/0004-heldout-findings.md) and [HELDOUT_LOG.md](HELDOUT_LOG.md). The claims were not changed.

## Limits

- **Everything is simulated.** The shippers, their rules, operators and the model's slips come from `configs/world.yml`. The model slips are set, not measured: it over-generalises scope 60% of the time, picks a wrong parameter 8%, misreads an email 10%. The study shows what the design does with those slips, not how often Claude makes them.
- **The first week has no memory.** It learns from corrections, so someone has to make them: 47.6 edits per 100 in week 1, against 47.6.
- **Rare rules go unlearned.** 38 real rules that mattered were never learned, mostly scoped rules that came up only a few times. Two pieces of agreeing evidence is the bar; lowering it raises harm.
- **Some wrong rules stay live.** 41 live rules at the end differ from the customer's real rule, mostly in scope, and behave the same on every task seen so far. Replay cannot tell them apart until a task does.
- **Scope narrowing mattered more than expected.** Without it, 15.7 edits per 100 against 14.1: more than the 10% the limit claim allowed.
- **The console runs the simulated proposer.** The Claude proposer (`src/platform/llm.ts`) is wired into the Temporal worker and validated by tests on its parser, not run in CI.

## Designs

- **No memory**: the agent produces the default output every time; operators correct it every time.
- **Rules configured by hand from emails**: people read customers' emails and configure the rule by hand a week later (80% of the time). What customers never write down stays manual.
- **Free-text notes in the prompt**: every correction and email becomes a note in the agent's prompt; nothing is typed, checked or removed, and the agent follows a relevant note 75% of the time.
- **Learned rules, no replay**: the platform with this one part changed.
- **Learned rules, no scope narrowing**: the platform with this one part changed.
- **Learned rules, never retired**: the platform with this one part changed.
- **Platform (all of it)**: typed rules with scope and provenance, activated only after replay against the customer's accepted work, scope narrowed when replay fails, retired when operators keep undoing them, expired when temporary.

## Run it

```bash
npm ci
npm test                       # vitest: engine, memory, store, service, study discipline, components
npm run crm -- dev             # the study on dev seeds (about 2.8 s), results/dev.json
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
