# SKILLS.md

## Add a rule kind
1. Add the body to `RuleBody`, its label and slot in `src/domain/types.ts`.
2. Apply it in `src/domain/engine.ts` (`applyOne`, `diff` if it touches a new field) and validate it in `src/platform/proposer.ts` and the Claude prompt in `src/platform/llm.ts` (bump `PROMPT_VERSION`).
3. Generate it in `src/world/customers.ts` and propose it in `src/sim/proposer.ts`; weight it in `configs/world.yml`.
4. Add engine and memory tests, run `npm run crm -- dev` and check the claims still hold on dev.

## Change a threshold
Edit `configs/platform.yml`, rerun dev and claims, and record why in an ADR. After the held-out run, a threshold change needs a new study, not a rerun.

## Regenerate reports
`npm run crm -- dev && npm run crm -- claims && npm run crm -- readme && npm run crm -- export`

## Run the held-out split (once)
`npm run crm -- lock`, commit, `npm run crm -- heldout`, `npm run crm -- readme && npm run crm -- export`, write up `HELDOUT_LOG.md`, commit.

## Investigate a wrong live rule
Open the console, find the rule, read its sources and replay; in code, `RuleMemory.replay(rule, week)` shows explains and breaks. If replay passed on data that could not tell two scopes apart, that is the known limit, not a bug.
