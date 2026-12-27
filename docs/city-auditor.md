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

## San Francisco pass-2 fixes (fix loop)

Scripts: `scripts/flatten-sf-streets.mjs` (pass 1 lateral flattening),
`scripts/fix-sf-city-pass2.mjs` (pass 2, builds on pass-1 tiles from commit `0babb29`),
and `scripts/build-sf-audit-pack.mjs`.

1. **Side-specific street widths** — the SF graph has asymmetric halves (`wl`/`wr`, e.g. 12 m
   vs 3.5 m on Cargo Way). Every detector/relocation now uses the half-width on the side the
   point is on (positive side = right = `wr`). This alone removed most false positives:
   building-in-road 3,570 → 282, prop-in-road 3,292 → 440.
2. **Mason / Pine / Stockton crest smoothing** — road centreline profiles are sampled every
   2 m, blurred with mirror-extended Gaussians (σ 10 m; extra σ 35 m for Pine/Stockton, σ 45 m
   for Mason), and the carriageway follows that street's own profile (no cross-street blend).
   Tile overlap strips are projected identically so roads crossing 256 m tile seams no longer
   keep an unsmoothed pass-1 strip. `crest-kink` 3,119 → 316; Mason Street 9 → 0 and all
   three seed streets 20 → 0.
3. **Buildings intersecting active geometry** — removed by zeroing `b_h`: 170 buildings
   intersecting elevated decks (exact box↔deck distance, side-specific margin, vertical
   threshold 4.5 m below deck) and 287 buildings intruding a surface carriageway (≥ 0.8 m).
   building-under-deck 117 → 0, building-in-road 3,570 → 0.
4. **Props / trees in carriageways or buildings** — moved 466 props and 365 trees to free kerb
   spots that are outside every carriageway (+0.9 m) and every building footprint; 276 props
   inside elevated decks or poking through low bridges were hidden with the site's skipped
   `p_kind = 9` slot. prop-in-road 3,292 → 0, prop-in-building 1,756 → 0,
   prop-through-deck 94 → 1.
5. **Bridge lamp masts** — 770 freeway masts whose shaft pierced a deck or whose base sat in an
   elevated carriageway were hidden via `lk` in `freeway.bin` (incl. Bristol Court
   `6461,-4548.9` / `6461.1,-4554.7`).
6. **Buried decks / deck overlap** — `SanFranciscoCity.groundAt` is level-aware (0.75→0.3 m
   snap-up cap, scans the graph's drivable decks and picks the highest at/below the car);
   `deck-slices-terrain` now only flags non-tunnel-adjacent decks buried >0.2 m mid-span, and
   pass 2 carves those corridor cells down to 1 m below the deck. Combined with coarse-LOD
   gating (only detailed streamed tiles are judged for terrain-dependent checks), multi-level
   mismatches 79 → 0 and deck-slices-terrain 94 → 0.
7. **Transbay bus tunnels / Stillman / tunnel camera shell** (from the previous pass) retained:
   busway tunnel decks + portal heights, the Stillman St freeway house removed, tunnel shell
   gated on the camera being inside the bore.
8. **Collision & building checks** — wall-shell collision probe (0.25 m inside walls, 0.9 m
   radius, streamed tiles only); building-in-road tests all ring vertices + bbox centre.

## Last measured result (headless Chrome, `?audit=1&city=sf`)

Static: **1,054 flags**: road-bump 424 (crest-kink 316, width-outlier 108); road-graph 341
(join-elevation 279, dead-end-water 35, unreachable 17, deck-mismatch 3, dangling-elevated 2,
heading-mismatch 5); prop-placement 21 (prop-through-deck 1, prop-overlap 20);
intersection 228 (building-overlap 228); collision-coverage 40 (building-no-hitbox on streamed
tiles). **Zero** flags for: building-in-road, building-under-deck, prop-in-road,
prop-in-building, deck-slices-terrain, multi-level, and the Mason/Pine/Stockton seed crests.

Probes: **634 flags** in ~54 s (probe-contact 468: 459 water-on-road + 9 missing-deck;
probe-yjump 86; probe-pitch 69; camera-occlusion 11 from autopilot drives).

## Seed-case status

| # | Seed | Status |
| --- | --- | --- |
| 1 | Crest kinks, Nob Hill (Pine/Stockton/Mason) | **0 flags** on Mason/Pine/Stockton (σ 35/45 m mirror blur + own-profile carriageway). Remaining 316 crest-kinks are other streets. |
| 2 | House under freeway, Stillman St | Removed; 0 flags within 45 m. |
| 3 | Tunnel with no road | Transbay bus tunnels get decks; deck-mismatch 3 citywide. |
| 4 | Bridge ending in a drop | 0 flags around Transbay; join-elevation 279 elsewhere (graph joins). |
| 5 | Streets falling off / dead ends | 35 dead-end-water + 17 unreachable clusters; 0 ordinary dangling ends (2 elevated remain). |
| 6 | Missing hitboxes | 40 buildings in streamed tiles (e.g. `sfb160465`); SF collision exists only for streamed tiles. |
| 7 | Bumpy / tilted streets generally | Lateral flatten + longitudinal smoothing; 316 crest-kinks + probe flags remain on other streets. |
| 8 | Yerba Buena multi-level snap | Level-aware ground query + layout snap cap 0.3 m; multi-level flags 0. |
| 9 | Deck slicing into road below | Buried decks carved; deck-slices-terrain 0 (normal ramps/portals no longer mislabeled). |
| 10 | Camera inside tunnel geometry | Shell gated on camera inside bore; autopilot probe reports 11 camera-blocked frames. |
| 11 | Streetlight in Bristol bridge road | 770 freeway masts hidden; lamp-through-deck 0 (1 other prop-through-deck remains). |

## Regression tests

- `tests/city-auditor.test.mjs` — smooth hill not flagged; 0.6 m / 3 m bump and a small
  0.25 m kink flagged; stacked-level snap-up flagged, level-aware query not; `?audit=1` lazy
  import gate and `__audit` API surface.
- `tests/sf-streets.test.mjs` — 6 hillside tiles 0 cliffs, 2 junction tiles ≤1 residual,
  tile overlaps exact (seam test passes after smoothing overlap strips too).
- `tests/sf-city.test.mjs` — 2,254 tiles and all mirrored SF assets present.
