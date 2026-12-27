# Hidden City Auditor (`?audit=1`)

The City Auditor is a dev/agent-only deformity detector for the playable cities
(Manhattan, San Francisco, Toronto). It is **lazily imported only when the URL has
`?audit=1`** (`src/App.tsx`); a normal URL never loads the module, adds no panel,
exposes no `window.__audit` and runs no telemetry loop.

## Opening it

| Purpose | URL |
| --- | --- |
| Audit mode (panel + API) | `/?audit=1&city=sf` (or `manhattan` / `toronto`) |
| Deep link to one flag | `/?audit=1&city=sf&flag=<flagId>` |
| Normal play (no traces) | `/?city=sf` |

In audit mode the panel opens on the right, automatically runs the static audit, groups
flags by class (severity-sorted), and lists each flag with class, severity, street,
coordinates, metrics, description and verdict buttons. Clicking a flag/thumbnail or **Go**
teleports the car + chase camera to the flag's viewpoint and captures a JPEG thumbnail.
`B` (audit mode only) marks a blemish at the current position with a screenshot and state.

## `window.__audit` API (audit mode only)

| Method | Behaviour |
| --- | --- |
| `runStatic()` | Runs all Layer-1 whole-city static audits; returns the newly added flags. |
| `runProbes()` | Runs centreline profile probes on every road plus autopilot PhysicsEngine drives on elevated/suspicious edges (budget 120 s); returns the flags. |
| `flags()` | Current flag list (copies). |
| `teleportTo(flagId)` | Moves car + camera to the flag; returns the `state()` snapshot. |
| `screenshot(flagId)` | Captures and stores a 480 px JPEG data URL from the flag's viewpoint. |
| `state()` | `{ position, heading, speed, mode, city, fps, groundContact, cameraOcclusion }`. |
| `setVerdict(flagId, "confirmed" \| "false-positive" \| "fixed", note?)` | Stores a verdict and persists it. |
| `export()` | Returns `{ version, buildId, city, exportedAt, flags, whitelist }` (panel Export also downloads it). |
| `import(json)` | Merges a report (flags, verdicts, notes, screenshots). |

## Detectors

**Layer 1 — static (whole city, no driving)**

- **road-bump** — elevation along each surface street centreline at 1 m, 41 m low-pass,
  residual peak > 0.12 m over a span < 8 m, or a > 25% grade jump across 12 m
  (`crest-kink`); road width outliers vs the same street's median (`width-outlier`).
- **road-graph** — join elevation mismatch > 0.3 m, fold-back joins, dangling elevated
  ends, dead ends in water, disconnected components unreachable from spawn, and
  bridge/tunnel deck surface coverage at the deck height (`missing-deck` /
  `deck-mismatch`).
- **prop-placement** — props/masts in a carriageway (`prop-in-road`), lamp masts whose
  shaft passes through a bridge deck above (`lamp-through-deck`) or props through decks,
  props inside building footprints, overlapping props. Uses the prebuilt
  `public/sf/audit-city.bin` pack (buildings + street props + freeway masts, built from
  the mirror tiles/freeway.bin by `scripts/build-sf-audit-pack.mjs`).
- **intersection** — buildings inside elevated road structures (`building-under-deck`),
  buildings intruding into a carriageway (`building-in-road`), footprint overlaps, and
  elevated decks sitting within ~2 m of the terrain/road below (`deck-slices-terrain`).
- **collision-coverage** — probes just inside building wall shells (colliders are wall
  capsules, so a centre probe is meaningless) and probes just outside elevated road
  edges for a barrier collider (`no-guardrail`). SF collision data only exists for
  streamed tiles, so the SF audit skips buildings whose tile has no loaded `near` data;
  teleport to a district to audit its colliders.
- **multi-level** — wherever 2+ drivable surfaces stack, queries `groundAt` at each
  level: flags `level-mismatch` (wrong height returned) and `snap-up` (from just below a
  level the query jumps onto a deck above the car).

**Layer 2 — probes**

- Profile probes: every drivable centreline at 1 m (`probe-yjump` level snaps, `probe-pitch`
  grade jerks, `probe-contact` water / missing deck).
- Autopilot drives (`PhysicsEngine.update`, fixed 1/60 s, steering to the centreline
  ahead, 11 m/s): logs y-jumps, ground-contact loss, pitch spikes and camera occlusion
  (raycast against the tunnel shell + building occlusion) and keeps a screenshot-ready
  flag per event.
- Camera occlusion test: 5 samples along camera→car inside buildings plus a ray against
  the tunnel interior shell.

**Layer 3 — live telemetry (audit mode only)**

A separate `requestAnimationFrame` loop watches manual play for y-snaps, pitch spikes,
loss of ground contact and camera occlusion, auto-saving a flag + screenshot. Nothing
runs when `audit=1` is absent.

## Storage

Everything is local IndexedDB (`flyingcar-city-auditor` → `flags`, keyed by stable flag
id) — flags, verdicts, notes and compressed JPEG thumbnails. No backend. Export/import
JSON moves reports between the user and agents. False-positive flags form the
`whitelist`.

## San Francisco pass-2 fixes (this pass)

Scripts: `scripts/flatten-sf-streets.mjs` (pass 1 lateral flattening),
`scripts/fix-sf-city-pass2.mjs` (pass 2, builds on pass-1 tiles), and
`scripts/build-sf-audit-pack.mjs`.

1. **Longitudinal crest smoothing** — road centreline profiles sampled every 2 m from
   the DEM, low-passed with σ = 6 m, then projected across the carriageway + sidewalk
   band using the pass-1 corridor weighting; tile overlap strips and cells within 15 cm
   of a pass-1 lateral cliff keep their pass-1 values, so seams and junction shapes do
   not regress. `road-bump/crest-kink` dropped from 3,119 (pass 1) to 843.
2. **Buildings intersecting freeway decks** — 52 building footprints (including
   `14_-6:66` under Route 80 at Stillman St, the seed-2 house) were zeroed in the tile
   `b_h` arrays so the renderer and collider skip them. Stillman St now audits clean.
3. **Street furniture in carriageways** — 13,271 tile props (`p_pos`) whose x/z was
   inside a carriageway were moved laterally to the kerb line (`p_pos` re-encoded with
   the tile codec, roundtrip-verified per tile).
4. **Bridge lamp masts** — 770 freeway masts whose shaft pierced a bridge deck or whose
   base sat inside an elevated carriageway (including the Bristol Court pole at
   `6461, -4548.9` / `6461.1, -4554.7`, seed 11) were hidden via `lk` in
   `freeway.bin`; `prop-placement/lamp-through-deck` is now 0.
5. **Transbay bus tunnels** — `fixTunnels` no longer excludes `busway`, portal heights
   prefer an elevated external ramp over a surface street, and portal nodes take their
   exact ramp height. The Transbay Bus Ramp no longer ends in a ~14 m drop; all flags
   around `3465, -1965` (deck-mismatch / join-elevation / multi-level) dropped to 0.
6. **Level-aware ground query** — `SanFranciscoCity.groundAt` only accepts decks at or
   below `car y + 0.75 m` and, when the site query returns a much lower deck, picks the
   highest drivable deck at/below that limit (`highestDeckBelow`). `multi-level/snap-up`
   dropped from 4 to 0.
7. **Tunnel camera shell** — the interior shell is now activated by the *camera* being
   inside the bore (not the car), so the chase camera outside a portal no longer sees a
   huge dark slab. Probe drives still flag camera-blocked frames for triage
   (`camera-occlusion`, 11 in the last run).
8. **Collision probe fix** — the auditor probes 0.25 m inside each wall midpoint with a
   0.9 m radius (matching the site's wall-capsule colliders) and only on tiles whose
   collision data is streamed. The 8,325 false "no hitbox" flags became 40 real ones in
   streamed tiles (e.g. `sfb160465` at Stillman St has no collider).

## Last measured result (headless Chrome, `?audit=1&city=sf`)

Static: **10,881 flags** (~4 s after the 14 MB index loads): road-bump 1,227
(crest-kink 843, width 384); road-graph 335; prop-placement 5,186 (prop-in-road 3,291,
prop-in-building 1,754, prop-through-deck 94, prop-overlap 47); intersection 4,014
(building-in-road 3,570, building-overlap 234, building-under-deck 117,
deck-slices-terrain 93); multi-level 79 (all level-mismatch, 0 snap-up);
collision-coverage 40 (building-no-hitbox) + 0 guardrail.

Probes: **653 flags** in ~34 s (probe-contact 471: 459 water-on-road + 12 missing-deck;
probe-yjump 102; probe-pitch 69; camera-occlusion 11 from autopilot drives).

Remaining known findings are recorded as flags with verdict buttons; the largest
classes (building-in-road, prop-in-road, prop-in-building) are real data/OBB overlaps
and prop scatter that need per-class tolerance/whitelisting rather than a blanket
terrain edit.

## Seed-case status

| # | Seed | Status |
| --- | --- | --- |
| 1 | Crest kinks, Nob Hill (Pine/Stockton/Mason) | Pass-2 σ6 longitudinal smoothing; Mason still has 6 `crest-kink` flags on the 2380,-2284 block; Pine/Stockton residual peaks are now broad (>8 m) hill curvature and no longer flagged. |
| 2 | House under freeway, Stillman St | Removed building `14_-6:66`; 0 flags within 45 m. |
| 3 | Tunnel with no road | Transbay bus tunnels now get decks through `fixTunnels`; deck-mismatch 51 → 4 citywide. |
| 4 | Bridge ending in a drop | Transbay ramp/tunnel joins now match exactly (0 flags around 3465,-1965); join-elevation 292 → 273 elsewhere. |
| 5 | Streets falling off / dead ends | 36 dead-end-water + 17 unreachable components flagged; 0 dangling-elevated. |
| 6 | Missing hitboxes | Wall-shell probe flags 40 buildings in streamed tiles (e.g. `sfb160465`); SF collision only exists for streamed tiles. |
| 7 | Bumpy / tilted streets generally | Lateral flatten (pass 1) + longitudinal smoothing (pass 2); 843 crest-kinks + 69 probe pitch flags remain for triage. |
| 8 | Yerba Buena multi-level snap | Level-aware `groundAt` (0.75 m snap cap + highest deck below); snap-up flags 4 → 0; 79 level-mismatch stacked ramps remain flagged. |
| 9 | Deck slicing into road below | `deck-slices-terrain` flags 93 including `e6982` at `6261,-4300` (0.6 m clearance). |
| 10 | Camera inside tunnel geometry | Shell now gated on camera inside bore; autopilot probe camera-occlusion detects 11 blocked frames. |
| 11 | Streetlight in Bristol bridge road | 770 freeway masts hidden (incl. 6461,-4548.9 and 6461.1,-4554.7); lamp-through-deck 0. |

## Regression tests

- `tests/city-auditor.test.mjs` — builds `src/audit/detectors.ts` with esbuild and
  checks: smooth real hill is not flagged; a 0.6 m / 3 m speed bump is flagged; a >25%
  grade kink is flagged; stacked-level snap-up is flagged and a level-aware query is
  not; `?audit=1` lazy import gate and `__audit` API surface exist.
- `tests/sf-streets.test.mjs` — tile flatness / seam regression after pass 1 + pass 2
  (6 hillside tiles at 0 cliffs, 2 junction tiles at ≤1 residual each, overlaps exact).
- `tests/sf-city.test.mjs` — 2,254 tiles and all mirrored SF assets present.
