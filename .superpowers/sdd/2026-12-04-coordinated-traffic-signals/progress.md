# SDD ledger — plan: docs/superpowers/plans/2026-12-04-coordinated-traffic-signals.md

Setup: executing in the current working tree with the user's approved native execution; existing uncommitted work must be preserved. No automatic commits per plan constraint.
Setup: executing-plans/subagent-driven-development helper scripts are unavailable; ledger and task checks are manual.
Pre-flight: Task 2 consumes Task 1 makeSignalPlan/group values; Task 3 consumes makeSignalPlan, signalPhaseAt, and approachStop. Names and group values match the approved plan.
Test seams confirmed by approved plan: pure timing public API; rendered signal body/lens instances; ManhattanCity approach query.
Task 1: complete (tests: node --experimental-strip-types --no-warnings tests/signals.test.mjs → 3771 assertions passed; npx tsc --noEmit → clean).
Task 1: Ruling: approachStop normalizes signed zero in returned direction components — strict equality public API should not expose -0; no physical behavior cost.
Task 2: complete (red: live audit had 1059 signal bodies / 0 lens instances; green: 991 bodies / 991 lens instances across 17 loaded chunks, all timing attributes finite, no page errors; npx tsc --noEmit clean).
Task 3: implementation complete; browser lifecycle, phase-query, streaming, visual, and regression checks pending.
Task 2 visual fix: browser console audit caught GLSL reserved word `active`; renamed to `lampOn`, reran with zero shader errors and inspected priority/crossing screenshots.
Task 1 review fixes: added mutually-parallel movement checks, deterministic arm ordering, and safe red fallback for strict-opposite arms split by skewed multi-arm geometry. Both regression tests were watched red then green.
Final unit/typecheck: 3776 assertions passed; npx tsc --noEmit clean.
Final city audit: 3961 signalized junctions, 14604 approaches, 133 permanent-red irregular arms, 1687 coordinated priority links; 0 unsafe same-phase pairs, 0 split opposite pairs, 0 bad offsets, 0 shuffle mismatches, 0 browser errors.
Final functional browser audit: 1059/1059 signal bodies linked to lenses; 0 CPU/rendered/query phase mismatches; 0 conflict failures; break/reset passed; chunk unload/reload timing and phase matched; 0 page or shader errors.
Final production build: npm run build passed. Latest fcprod: idle 46.3 FPS/449 draws, driving 44.8 FPS/478 draws, coast 42.0 FPS/485 draws, no page errors. Longer dev drive: 39.3–41.7 FPS driving, no page errors; one 372ms streaming outlier, queue drained.
