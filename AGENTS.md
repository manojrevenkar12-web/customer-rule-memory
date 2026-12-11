# AGENTS.md

## Fast feedback

```bash
npm test                 # all unit and component tests, about 3 s
npx tsc --noEmit         # types
npm run crm -- dev       # the study on dev seeds, about 3 s
npm run crm -- claims    # claims on dev
```

## Invariants

1. **The platform never imports the world.** `src/domain`, `src/platform` and `src/temporal` do not import `src/world` or `src/sim`. The simulated truth exists only to score. A test enforces it.
2. **The model proposes, code decides.** Model output is parsed by `validRule` and becomes a candidate; only replay, the configured thresholds or a person's decision make it live.
3. **Every rule keeps its provenance.** A rule's sources and log are never dropped; decisions record who made them.
4. **Workflows are deterministic.** All I/O sits in activities; `src/temporal/workflows.ts` uses no clock, randomness, network or Node APIs.
5. **Writes are versioned.** A store write names the version it read; a stale write fails and is retried from fresh state.
6. **All designs share the same luck.** Randomness is keyed (`src/lib/keyed.ts`) by seed and task, never by call order, so every design meets the same tasks, slips and mistakes.
7. **Settings live in config.** Thresholds, rates and seeds are in `configs/*.yml`, not in code.
8. **Generated files are generated.** `README.md`, `docs/charts/*.svg`, `public/data/results.json` and `results/*.json` come from `npm run crm`. Edit the template or the code.
9. **Held-out runs once.** `crm lock` hashes the claims and dev results; `crm heldout` refuses without a matching lock and refuses a second run. A failed claim is reported, never rewritten.

## Conventions

- TypeScript, ES modules, strict. Tests in `tests/`, vitest; component tests are `.test.tsx` and run in jsdom.
- Frontend: feature folders (`features/results`, `features/console`), shared tokens in `shared/tokens.ts` (no raw colours, sizes or durations in components), every data view has loading, error and empty states, motion from `motion/react` respects reduced motion.
- Commits: author Manoj Kumar Prakash; message says what changed and why.
