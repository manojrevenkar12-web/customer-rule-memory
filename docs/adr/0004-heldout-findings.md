# 0004: What the held-out run showed

The held-out seed was run once, after the claims and dev results were locked (`results/heldout.lock`). Eight of ten claims held. Two failed, and stay failed.

## Retiring rules did not reduce harm on held-out

`stale_rules_are_retired` claimed that without retirement, harm would be at least 1.5 times the platform's. On dev it was 1.8 times (35 vs 19). On held-out it was the same (4 vs 4), and the design without retirement needed slightly fewer edits (13.0 vs 14.1 per 100 in the last four weeks).

Why: on the held-out shippers few rules changed in a way replay had not already caught, while retirement also retired some correct rules after operators undid them for one-off reasons. Two overrides in two weeks is a blunt trigger.

What I would change next, in a new study rather than a rerun: retire on the share of in-scope tasks undone rather than a count, and send a would-be retirement to an operator first when the rule came from a customer's email.

## Scope narrowing mattered more than the limit claimed

`limit_scope_narrowing_barely_matters` claimed that without scope narrowing, edits would rise by less than 10%. On held-out they rose by about 11.5% (15.7 vs 14.1 per 100). This limit claim failed in the platform's favour: narrowing earned its place.

## What held

The main results held: 79% fewer operator edits than no memory, 71% fewer than configuring rules by hand from emails, 69% fewer wrong outputs reaching customers, and replay prevented almost all of the harm that activating every proposal causes (330 outputs made wrong without replay, 4 with it).
