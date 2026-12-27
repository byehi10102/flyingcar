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
   vs 3.5 m on Cargo Way). Every detector/relocation uses the half-width on the side the
   point is on (positive side = right = `wr`). building-in-road 3,570 → 0, prop-in-road 3,292 → 0.
2. **Crest smoothing** — road centreline profiles are sampled every 2 m, blurred with
   mirror-extended Gaussians (σ 28 m; σ 35 m extra for Pine/Stockton, σ 45 m for Mason),
   geometric crossings of two profiled streets are blended to one shared height, and the
   carriageway follows that street's own profile. Tile overlap strips are projected identically
   so tile seams stay bit-exact. `crest-kink` 3,119 → 66 (all 66 are 0.12–0.4 m grid-cell
   ripples on steep hairpin streets such as crooked Lombard, Jones and Filbert, where two legs
   of a switchback share 4 m height-grid cells; Mason/Pine/Stockton stay 0).
3. **Width outliers** — the old street-median rule flagged real dual carriageways (one-way
   halves beside full-width edges), multi-lane widenings and long wide Avenue stretches. The
   detector now compares with same-street + same-lanes + same-direction peers and only flags an
   abrupt step with no same-width continuation. The remaining 24 junction stubs (e.g. Montcalm
   St 11 m stub, 23.8 m wide vs 9.2 m street) are normalised to the peer median in
   `SanFranciscoCity.fixRoadWidths()` and in pass 2 (also used for building/prop margins).
   width-outlier 108 → 0.
4. **Join elevation** — two causes: (a) pass-2 corridor carving cut a 1 m trench into bridge
   abutments, and (b) surface profiles were not tied to deck ends. Pass 2 now anchors every
   at-grade profile end to the shared elevated deck end (smooth 24–90 m ramp), pins the four
   bilinear grid corners around each join to the deck height, and carving skips the outer 12 m
   of each deck (bridge ends + 3.5 m around join pins). The detector also only judges joins
   where detailed streamed tiles are loaded (the coarse far heightmap cannot be compared with a
   deck). join-elevation 279 → 0.
5. **Building overlap** — the detector now requires real 3D volume intersection (vertical
   bands must overlap ≥ 0.5 m and ≥ half the shorter building) and treats nested towers rising
   from a wider podium, much lower wings, and same-base upper-storey volumes as tiered
   buildings (not collisions). Pass 2 removes the smaller-footprint box of every still-flagged
   pair (26 buildings: hidden inner boxes such as the 8×8 shed inside the 91×113 depot at
   5883,-5247, duplicate stacked boxes, and colliding peer footprints). building-overlap 228 → 0.
6. **Buildings intersecting active geometry** — removed by zeroing `b_h`: 170 buildings
   intersecting elevated decks and 273 buildings intruding a surface carriageway (≥ 0.8 m).
   building-under-deck 117 → 0.
7. **Props / trees / masts** — 447 props and 351 trees moved to free kerbs outside every
   carriageway (+0.9 m) and building; 276 props inside elevated decks or poking through low
   bridges hidden via the site's skipped `p_kind = 9` slot; 770 freeway masts hidden via `lk`
   in `freeway.bin`. prop-in-road 0, prop-in-building 0, prop-through-deck 1.
8. **Buried decks / multi-level** — `SanFranciscoCity.groundAt` is level-aware (0.3 m snap-up
   cap + highest drivable deck at/below the car); `deck-slices-terrain` flags only non-portal
   buried decks and pass 2 carves mid-span corridor cells to 1 m below the deck. multi-level 0,
   deck-slices-terrain 0.
9. **Transbay bus tunnels / Stillman / tunnel camera shell** retained from the earlier pass.

## Fix loop 2 — remaining open sets (2026-12-27)

1. **Hairpin crest-kink ripples (66 → 21)** — the residuals were grid aliasing: the 4 m height
   grid plus bilinear sampling turns curvature at steep switchbacks (crooked Lombard, Jones,
   Filbert, Clay) into 6–12 m ripples along the centreline. Pass 2 now runs a 5-point spatial
   anti-alias (0.4 centre + 0.15 per neighbour) on the world-space projected field (seam-exact,
   skips real cliffs > 1.8 m so terraced hillside streets keep their step), then re-pins join
   corners. The 21 survivors are 0.12–0.24 m residual on switchbacks whose two legs share one
   4 m grid cell — below the road-grid resolution.
2. **dead-end-water (35 → 0)** — `inWorld` tested only an edge midpoint against the far-heightmap
   box (which is 512 m wider east and 48 m wider south than the tile set) with a ±64 m margin,
   so regional roads outside the tiles were audited against the site's "no tile = water"
   fallback. Adapters now take the tile bounds from `ctx.index.tiles` and require the midpoint
   and both endpoints inside; the detector also skips endpoints outside `inBounds`.
3. **unreachable (17 → 0)** — same coverage cut (6 out-of-bounds components), plus 14 small
   drivable islands inside the city that are isolated in the source graph (alley stubs: Belden
   Place, Hardie Place, Hotaling Place, Spofford/Spring/Gold/Balance/Clarence, unnamed; Fort
   Mason cluster; Presidio service lanes; Marina fragment). `SanFranciscoCity.pruneIsolatedRoads()`
   runs a spawn-connected BFS over the tile-bounded drivable graph and demotes components with
   ≤ 20 nodes to `lanes = 0` (terrain, street mesh and colliders remain; manual driving is
   unaffected, the graph stops claiming they are routable).
4. **building-no-hitbox (40 → 0)** — the site builds wall capsules per tile at LOD 0, and a
   building straddling a tile border keeps its capsules in its own tile's `near` list, which
   `world.collide` searches across the 3×3 neighbourhood. The audit only checked the probe
   tile's `near`, so buildings whose source tile had not yet reached LOD 0 looked hitbox-less.
   `collidable` now requires all nine neighbouring tiles to have `data` + `near` before judging
   a wall probe.
5. **prop-overlap (19 → 0)** — source tiles place duplicate street furniture (lamp/hydrant/bench
   within 0.5 m) in a few downtown spots. Pass 2 now keeps an 8 m grid of already-kept non-tree
   props across tiles and hides the later prop of any pair closer than 0.5 m via the site's
   skipped `p_kind = 9` slot (21 hidden).
6. **Coverage-cut joins** — nodes whose other connection was dropped at the tile boundary are
   exposed as `isCutNode`; `dead-end-water`, `dangling-elevated` and `heading-mismatch` skip
   them (dangling-elevated 1 → 0, heading-mismatch 6 → 0).

## Last measured result (headless Chrome, `?audit=1&city=sf`)

Static: **25 flags**: road-bump 21 (crest-kink; width-outlier 0); road-graph 3 (deck-mismatch);
prop-placement 1 (prop-through-deck). **Zero** flags for: dead-end-water, unreachable,
building-no-hitbox, prop-overlap, join-elevation, building-overlap, width-outlier,
building-in-road, building-under-deck, prop-in-road, prop-in-building, deck-slices-terrain,
multi-level, dangling-elevated, heading-mismatch and the Mason/Pine/Stockton seed crests.

Pass-2 stats: profiled 21,863 edges, σ28/35/45 smoothing + crossing blend + σ4 profile
anti-alias, spatial grid anti-alias, 24 width stubs normalised, 229 join-anchored profiles,
170 deck + 273 road + 26 overlap buildings removed, 447 props + 351 trees moved, 276 props +
21 overlapping props hidden, 770 masts hidden; tile overlap seams bit-exact.

## Seed-case status

| # | Seed | Status |
| --- | --- | --- |
| 1 | Crest kinks, Nob Hill (Pine/Stockton/Mason) | **0 flags** on Mason/Pine/Stockton. Other-street crest-kinks 316 → 66 → 21 (hairpin grid scale ≤ 0.24 m). |
| 2 | House under freeway, Stillman St | Removed; 0 flags within 45 m. |
| 3 | Tunnel with no road | Transbay bus tunnels get decks; deck-mismatch 3 citywide. |
| 4 | Bridge ending in a drop | join-elevation 0, dangling-elevated 0. |
| 5 | Streets falling off / dead ends | dead-end-water 0, unreachable 0 (isolated source-graph alleys demoted from drivable graph). |
| 6 | Missing hitboxes | building-no-hitbox 0 (3×3 near-tile gate; streamed-tile colliders intact). |
| 7 | Bumpy / tilted streets generally | Lateral flatten + σ28 smoothing + crossing blend + spatial anti-alias; 21 hairpin ripples remain. |
| 8 | Yerba Buena multi-level snap | Level-aware ground query + 0.3 m snap cap; multi-level flags 0. |
| 9 | Deck slicing into road below | Buried decks carved (ends excluded); deck-slices-terrain 0. |
| 10 | Camera inside tunnel geometry | Shell gated on camera inside bore. |
| 11 | Streetlight in Bristol bridge road | 770 freeway masts hidden; 1 prop-through-deck remains. |

## Regression tests

- `tests/city-auditor.test.mjs` — smooth hill not flagged; 0.6 m / 3 m bump and 0.25 m kink
  flagged; crest/join ignored on coarse tiles; width stub flagged but dual-carriageway
  continuation not; building overlap flags coincident volumes but not podium+tower or stacked
  tiers; out-of-bounds / cut-node dead ends and fold joins ignored; stacked-level snap-up
  flagged, level-aware query not; `?audit=1` lazy gate/API surface.
- `tests/sf-streets.test.mjs` — 6 hillside tiles 0 cliffs, 2 junction tiles ≤1 residual, tile
  overlaps exact (incl. after spatial anti-alias; terraced-street cliffs preserved).
- `tests/sf-city.test.mjs` — 2,254 tiles and all mirrored SF assets present.
- `tests/sf-loading.test.mjs` — loading timeout/cancellation.
