# Coordinated Traffic Signals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make every existing intersection signal display coordinated red/yellow/green phases and expose matching approach stop-line state without changing driving or adding AI traffic.

**Architecture:** A pure timing module assigns compatible approach groups and deterministic green-wave offsets. Instanced lens meshes evaluate the same cycle from the shared world clock, while the pure module answers CPU stop-line queries.

**Tech Stack:** TypeScript, Three.js, Vite, Node assert tests, existing Playwright browser-audit setup.

**Spec:** `docs/superpowers/specs/2026-12-04-coordinated-traffic-signals-design.md`

## Global Constraints
- 26-second cycle: 10 s green, 2 s yellow, 1 s all-red for each of two groups.
- Green-wave speed is 12 m/s along the canonical priority direction.
- No AI cars, player enforcement, new dependencies, or physics changes.
- Preserve existing signal positions, body instances, prop collision, chunk streaming, break/reset, minimap, flight, and mobile controls.
- Do not commit automatically: the working tree already contains unrelated uncommitted changes.

## Review Focus
- Irregular/multi-arm junction: unclassifiable arms must remain red (Task 1 test).
- Negative or large clock values: phases must remain valid and deterministic (Task 1 test).
- Chunk reload: identical junction/time must produce identical lens state (Task 2 browser check).
- Broken/reset signal: lenses must disappear and restore with the pole (Task 3 browser check).
- Loaded scene cost: lens rendering must not cause a material draw/frame regression (Task 3 benchmark).

---

### Task 1: Pure signal timing and grouping

**Files:**
- Create: `src/manhattan/world/signals.ts`
- Test: `tests/signals.test.mjs`

**Interfaces:**
- Produces: `SignalPhase` (`0 = red`, `1 = yellow`, `2 = green`), `SignalPlan`, `makeSignalPlan(J, ends, clsOf)`, `signalPhaseAt(time, offset, group)`, `approachStop(J, end)`.
- `makeSignalPlan` returns `{ offset, groups: Map<JEnd, number>, priority: JEnd | null }`; group `-1` means permanently red.

- [x] **Step 1: Write failing Node assert tests**
  Cover exact phase boundaries 0/10/12/13/23/25/26 seconds, negative and large times, opposite-arm equality, no simultaneous green/yellow between groups, mandatory all-red windows, deterministic offsets after shuffling arm order, and permanent red for an incompatible fifth arm.

- [x] **Step 2: Run tests and verify the module is missing**
  Run: `node --experimental-strip-types --no-warnings tests/signals.test.mjs`
  Expected: FAIL because `signals.ts` does not exist.

- [x] **Step 3: Implement the pure timing module**
  Use only erasable TypeScript and type-only imports so Node can execute it directly. Select the highest-priority compatible opposite pair by road class, width, and direction; assign parallel arms to its group, the crossing compatible axis to group 1, and all other arms to `-1`. Canonicalize the priority direction before calculating `offset = positiveModulo(dot(junction, direction) / 12, 26)`.

- [x] **Step 4: Run tests and typecheck**
  Run the test command above and `npx tsc --noEmit`.
  Expected: all assertions PASS; typecheck clean.

### Task 2: Synchronized instanced lens rendering

**Files:**
- Create: `src/manhattan/world/signalMaterial.ts`
- Modify: `src/manhattan/world/props.ts` signal geometry and signal-emission/final-mesh sections.
- Test: temporary Playwright audit under the approved opencode temp directory.

**Interfaces:**
- Consumes: Task 1 `makeSignalPlan` and group values.
- Produces: `makeSignalLensMaterial()` and per-lens-instance timing attributes `{ group, offset }`; one lens instance for every existing signal body instance.

- [x] **Step 1: Split geometry without moving any fixture**
  Keep housings, poles, mast arms, and pedestrian boxes in `g.signal`. Move only the nine red/yellow/green lens boxes into `g.signalLenses`; encode red/yellow/green as lens indices 0/1/2 in the existing glow attribute.

- [x] **Step 2: Implement the lens material**
  Use the shared `G.uTime`, lens index, and per-instance `{group, offset}` attributes. Evaluate the same 26-second boundaries as Task 1; active lenses are bright and inactive lenses dark. Do not update instance matrices or colors per frame.

- [x] **Step 3: Attach timing metadata and emit one instanced lens mesh per chunk**
  Reuse the body's exact instance matrices. Add only the lens geometry's instanced timing attribute. Keep the existing body mesh and collider list unchanged for this task.

- [x] **Step 4: Typecheck and inspect the live scene**
  Run `npx tsc --noEmit`, load the dev game, and assert lens count equals signal-body count, every lens instance has a finite group/offset, and opposite approaches share state. Sample the same junction on both sides of the cycle and verify the active lens changes.

### Task 3: Stop-line query, prop lifecycle, and regression verification

**Files:**
- Modify: `src/manhattan/world/world.ts`, `src/manhattan/world/props.ts` collider finalization, `src/world/ManhattanCity.ts`.
- Test: temporary Playwright lifecycle/performance audit plus Task 1 tests.

**Interfaces:**
- Produces: `ManhattanCity.approachSignal(x, z, dirX, dirZ)` returning the nearest aligned approach's phase, junction, travel direction, and stop-line pose, or `null`.

- [x] **Step 1: Link lens meshes to existing secondary collider meshes**
  Populate `mesh2`, `instanceId2`, and `origMatrix2` for signal colliders so existing `breakProp` and `resetBrokenProps` operate on body and lenses together.

- [x] **Step 2: Implement the nearest aligned approach query**
  Search nearby junctions, reject arms not aligned with the supplied travel direction, compute the stop pose with Task 1 `approachStop`, and evaluate Task 1 `signalPhaseAt` at the shared world clock. Delegate through `ManhattanCity`.

- [x] **Step 3: Run functional checks**
  Verify query state matches rendered timing at several clock values; breaking a signal removes both meshes and reset restores both; unloading/reloading a chunk preserves phase at a fixed clock. Confirm no browser exceptions.

- [x] **Step 4: Run final regression checks**
  Run `node --experimental-strip-types --no-warnings tests/signals.test.mjs`, `npx tsc --noEmit`, `npm run build`, the existing production/driving benchmark, and fresh intersection screenshots. Compare draw calls and frame timings with the current baseline and report any remaining limitation.
