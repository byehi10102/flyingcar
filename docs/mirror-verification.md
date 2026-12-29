# City mirrors — what is embedded and how it was verified (2026-12-28)

All four cities run the real city engine underneath the game's WebGL canvas (the car, HUD,
physics and minimap stay in this repo):

| City | Engine embedded | Location | Size |
| --- | --- | --- | --- |
| Manhattan | BikeNYC (bikenyc.netlify.app) | `public/bikenyc/` + `public/models/…` | 105 MB |
| San Francisco | RideAroundSF (ridearoundsf.com) | `public/sf/` | 130 MB |
| Toronto | toronto-simulator built from GitHub | `public/toronto/` | 302 MB |
| Washington, D.C. | Open DC built from GitHub | `public/dc/` | 396 MB (3,210 files, lean entry) |

Each iframe is same-origin, drawn beneath a transparent Three.js canvas (`App.tsx`), and receives
the camera pose through a small hook (`__extCam`; SF uses its public `scoot.ctx.cameraman`).
Nothing is downloaded from the original sites at runtime.

## Manhattan — BikeNYC mirror

- `public/bikenyc/index.html` is the site page with a BikeNYC camera hook (`__extCam`) and exposes
  `__siteCtx` / `__fw`. `SITE_FRAME_PATH` disables the non-city systems through its own URL
  switch: `no=cars,traffic,crowd,people,bike,ride,tricks,rider.body,rider.motion,sound,credits,ui,film,eggs,clutter,rooms,boats,tram,wires`.
- File manifest: `__fwFiles` in `index.html` lists 802 entries. 626 exist locally; the only 176
  absent are `audio/*` (5 crate files of the disabled sound system). Nothing an enabled feature
  asks for is missing on desktop or phone.
- **Phone tier (iPhone/iPad)**: BikeNYC auto-selects its `phone` quality tier on phones (and on
  coarse-pointer tablets), which loads a different, lighter texture set from `phone/*`. Those 45
  files (11 crates + direct files, 8.4 MB) plus `people/colour.avif` are mirrored from the live
  site, so the phone tier no longer fails on missing files (it used to log missing-file errors and
  drop trees, signs and street furniture). iPhone-UA emulation (393×852, DPR 3): tier `phone`,
  loaded in 36 s, **0 errors / 0 missing / 0 failed**, trees, leaves, signs and furniture render.
- In-game check (headless Chrome, 1366×768, Intel Arc 130V): loaded in 18.5 s, **zero missing
  requests** (only the site's `favicon.ico`), HUD `WEST VILLAGE — PERRY STREET`, ~47 FPS.
- Quality hook: `__siteCtx.quality.ratio` + `resize` → renderer pixel ratio (verified: 1.5 auto →
  0.7 Performance → 1.0 Balanced → 2 Ultra → 1.5 Auto; canvas 1366×768 → 956×537 at Performance).

## San Francisco — RideAroundSF mirror (re-mirrored 2026-12-28)

- `public/sf/index.html` wraps the live site build `r/846f5e542d/` (base href, hidden site UI) and
  loads the site's real `assets/index-CcxuHPv6.js` and its lazy chunks/workers. Its own
  `skip=journey,rider,sound,guide,phone,cars,people,wheels,cab,camps,wear,tags,market,life,trail,yards,fuel,freeway`
  list leaves the city, terrain, buildings, trees and street furniture in place.
- Re-mirror check (2026-12-28, live `ridearoundsf.com` build `846f5e542d`, replaced the Dec-23
  `d00dbeec96` / `index-CO8NRnMx.js` build):
  - `assets/` holds 69 files: the entry, the 58 HTML-referenced chunks/styles, lazy chunks and the
    workers `load.worker-DojKSXft.js`, `skins.worker-CKBe68AJ.js`, `work.worker-BCpnaIk-.js`,
    `noise.worker-BgM0PUGG.js`, `pack.worker-op1JSQAq.js`, `worker-DTBm2nFP.js` and
    `worker-Dort9sV4.js`. A closure scan over every downloaded JS/CSS file finds 0 unresolved
    chunk/style references;
  - the 183 static files (textures, data tables, `journey/`, `world/index.json`, `world/graph.bin`,
    `world/far.bin`) were re-fetched and are byte-identical to the Dec-23 mirror; the new build
    also loads `credits.json`, `journey/search.bin`, `journey/firms.bin` and `guide/lanes.bin`,
    which were added;
  - all 2,254 live `world/tiles/*.bin` files are byte-identical to the unpatched tiles in git
    history (`0489e6a`), so the patched world data (flat streets, pass-2 fixes, hidden lamp masts
    in `freeway/freeway.bin`) is kept unchanged;
  - `window.scoot.ctx` keeps the `world` / `graph` / `governor` / `camera` hooks and the
    governor keeps `pick('low' | 'mid' | 'high' | '')` and a `burn` getter/setter, so the host
    adapter and Quality bar need no change. Checked in the preview browser with the host's
    frame URL (`/sf/index.html?skip=…&at=2590.68,-2457.59,81`): `window.scoot.ready` true,
    `error` 0, 97 resource requests with 0 failed responses, `ctx` exposes `renderer`, `scene`,
    `camera`, `graph` (22,943 edges), `world` (26 tiles resident, settled) and `governor`;
    `pick('low')` / `pick('high')` / `pick('')` and the `burn` setter respond as the Quality bar
    expects (fixed true/false, burn 0.92 → 1.25 → 1).
- Completeness check against the captured live site (2026-12-23, data unchanged in the 2026-12-28
  build):
  - all 58 asset/stylesheet references in the live HTML exist in the mirror;
  - `world/index.json` lists **2,254 tiles** and `world/tiles/` contains exactly those 2,254
    files (80.2 MB; `world/graph.bin` 600 KB and `world/far.bin` 1.39 MB also present);
  - the 67 `*.s.webp` small texture variants (6.2 MB) the site requests only in its low/slim
    phone mode are present (they were missing until 2026-12-26 and broke the phone low tier);
  - the only binary edits are the mirror wrapper (`public/sf/index.html`), the earlier
    Stockton St/2688,-2253 smoothing in `world/tiles/10_-9.bin`, the street/sidewalk
    cross-section flattening applied to 1,966 tile height grids on 2026-12-26
    (`scripts/flatten-sf-streets.mjs`), and the pass-2 fixes of 2026-12-27
    (`scripts/fix-sf-city-pass2.mjs`: σ28/35/45 mirror-extended crest smoothing with crossing-level blend, join anchoring and spatial grid anti-alias, 170 deck + 273 road + 26 overlap buildings removed, 24 width stubs normalised, 447 props + 351 trees moved to kerbs, 276 props + 21 overlapping props hidden, 770 freeway lamp masts hidden in `freeway/freeway.bin`), plus the auditor index
    `public/sf/audit-city.bin` (13.9 MB, built from those tiles by
    `scripts/build-sf-audit-pack.mjs`; loaded only in `?audit=1` mode).
- **Phones/tablets**: `SF_FRAME_PATH` no longer pins `q=high`; the site's own governor picks `low`
  + its memory-slim mode on phones (and its measured tier on desktop), and our Quality bar still
  overrides it live. The wrapper keeps a lighter streaming band on handhelds (near 140 m / mid
  600 m configured, capped to 330 m by no-wide mode) instead of the desktop 420/1380 m band, and the loader's settle radius
  follows the band, so the spawn area is ready quickly and memory stays in check. iPhone-UA
  emulation (393×852, DPR 3): loaded in 53 s, 0 errors / 0 missing / 0 failed, 37 FPS headless.
- REA inspection (Chrome DevTools Protocol, `inspect_web_page` on `http://localhost:5173/?city=sf`,
  evidence `ev_9d9a6191f85962b34348341c8405bbbed1a9528349541ab182b3b1d2178451c3`): the page loads 86
  scripts; the inner frame is `/sf/index.html?skip=…&at=2590.68,-2457.59,81` (the inspection
  snapshot had `&q=high`, since removed) and all
  SF scripts come from `http://localhost:5173/sf/r/d00dbeec96/assets/…` (Dec-23 build; now
  `r/846f5e542d/`, e.g.
  `clear-BucWk8hK.js`, …). `analyze_web_bundle` was attempted on the same target but the REA
  process ran out of memory on Three.js + the SF bundle; the passive inspection evidence above
  is the retained result. `ev_64628f90…` is the REA target listing of the live site.
- In-game check: loaded in 11–22 s, **zero missing requests** (except favicon), HUD
  `NOB HILL — CALIFORNIA STREET`, 49 FPS.
- Quality hook: the site's own governor `scoot.ctx.governor.pick('low' | 'mid' | 'high' | '')`
  plus a `burn` multiplier for Ultra (verified: auto `mid` share .85 → Performance `low`
  .69 → Balanced `mid` .85 → Ultra `high` burn 1.25, pixel ratio 1.25 → Auto unfixed).
- **Live drift**: the Dec-25 drift (live `index-XewMsw2v.js` vs the mirrored Dec-23
  `index-CO8NRnMx.js`) is resolved: the 2026-12-28 re-mirror captured build `846f5e542d`
  (`assets/index-CcxuHPv6.js`). Tiles are addressed by grid coordinate
  (`world/tiles/<i>_<j>.bin`); `world/index.json` was identical, so the patched tiles carried
  over. Compare `world/index.json` and the tile hashes again after a future re-mirror.

### San Francisco — street audit and fixes (2026-12-25)

An in-page harness drove the game's physics over every sample of every drivable SF graph edge
(277 blocks, 22,836 edges, 554,859 samples) and checked `resolveVehicle` pushes, ground vs model
height on bridges, steep steps, water on roads and tunnel decks. First full pass: 588 collision
samples, 9 bridge-height mismatches, tunnels with no model deck under the hills. After the fixes
in `src/world/SanFranciscoCity.ts`:

- Every drivable tunnel chain (Stockton, Broadway, Geary, Presidio Parkway, MacArthur, San Jose
  Ave, …) gets a deck profile between its portal road heights (`fixTunnels`/`applyTunnelChain`),
  refreshed from LOD-0 terrain as portal tiles stream in (`refreshTunnelDecks`); chains that only
  surface in unmodeled water or dead-end on themselves are left alone. Tunnel edges are not
  flagged `bridge` — a private corridor layer (`corridorNear`/`corridorDeckAt`/`corridorLevel`)
  owns them so shallow decks never fight the surface streets above. A concrete bore shell with
  ceiling, side walls and a dim light strip is drawn in-game only while inside (`buildTunnelOverlay`).
- Bridge/tunnel guard-rail posts and rails are skipped when they sit above the car, across a
  carriageway, or at a tunnel portal; corridor/bridge clamping only applies to the edge the car
  is actually on (nearest-road ownership, terrain guard, vertical tolerance, no beyond-end picks).
- Tile `near` colliders are sanitized when loaded: baked parked-car capsules are disabled and
  building-wall capsules that run through a carriageway at a tile seam are dropped.
- `groundAt` no longer lets the site's deck preference lift a surface car onto a low parallel
  deck (20th Street viaduct, Treasure Island ramps): a deck pick outside its own carriageway with
  a nearer surface road returns that road instead.
- Building roofs above a tunnel bore are no longer landable (`roofAt`/`inside` guard).

Re-audit: 10 collision samples (4 inside non-drivable busway tunnels, 5 toll-plaza guard nudges
of 0.05–0.41 m at the Golden Gate Bridge/Presidio, 1 6-cm wall nudge on California Street), 1
bridge-height mismatch (3rd Street, 1.26 m), water-on-road samples unchanged (unmodeled Daly
City/Marin).
Drive-through check (full throttle from the portal approach): Stockton both directions, Broadway
both directions, Geary and Presidio Parkway keep hull 100 and TUNNEL ground through the bores.

Known limit: a tunnel's portal height before its nearby LOD-0 tile has streamed in comes from the
coarse far heightmap (off by up to ~7 m at Broadway/Presidio). Normal driving prefetches tiles
ahead so this settles before arrival; teleporting straight into a portal while the tile is still
coarse can put the car on the hill above the bore until the tile refines.

### San Francisco — street and sidewalk flatness (2026-12-26)

RideAroundSF builds every road, sidewalk and building height from each tile's 67×67 height grid
(4 m spacing) and the raw DEM tilts a sidewalk across its width toward the buildings on hillside
blocks. `scripts/flatten-sf-streets.mjs` rebuilds those height grids from the mirrored
`world/graph.bin`: for each non-bridge/non-tunnel surface street it projects the road centerline
grade across the carriageway + sidewalk band (+6 m grid margin), interpolating between the
road's own centreline samples and averaging overlapping corridors at junctions. The longitudinal
slope of a real hill is unchanged; only the lateral DEM tilt is removed. All 1,966 affected
tiles were rewritten in place with the same uint16 delta/byte-shuffle `h` codec (script output
matches the checked-in tiles byte-for-byte; 2,254 tiles still present, 80 MB).

- Quantitative check on the mirror's own vector sidewalk polygons: flat-road triangles
  (`slope < 5°`) sharing an edge with a sidewalk triangle that was >0.4 m off the road plane
  dropped from **2,406 to 648** (73% fewer); the 8 hillside tiles covered by the regression
  test (previously up to 34 hits each) are now **0** (`tests/sf-streets.test.mjs`).
  The remaining hits are dominated by freeway embankments, off-road park trails/stairs and
  steep junction ramps, not ordinary sidewalks.
- Visual before/after (aligned street-level + overhead, headless Chrome): 30th St/Noe Valley
  (373,3132), 15th Ave/Noriega (-3064,1564), Laguna Honda/Forest Knolls (-2212,1947),
  Kensington Way (-2073,3060), Baden/Circular (-186,4405), Noe Valley, Twin Peaks Blvd and
  Bayshore now show level sidewalk strips at road height; the DEM bank sits outside the slab
  instead of tilting the pavement. Downtown/Market intersections and bridges/tunnels are
  unchanged. Tile overlap seams retain only the 2 pre-existing >5 cm pairs (the 7 m cliff at
  8_-18); no new seam steps were introduced.
- Regression: `tests/sf-streets.test.mjs` (flatness of eight previously-broken hillside tiles +
  height seam overlap), `tests/sf-city.test.mjs`; host/upstream TypeScript and production build
  unchanged.

### San Francisco — pass 2 + hidden City Auditor (2026-12-27)

- `scripts/fix-sf-city-pass2.mjs` rebuilds street centreline profiles (2 m DEM samples,
  Gaussian sigma 28 m; 35/45 m for Pine/Stockton/Mason), blends at-grade street crossings to a
  shared height, anchors surface profiles to elevated deck ends (join pins + 24–90 m ramps),
  and re-projects the carriageway + sidewalk band with seam-exact overlap strips. Also zeroes
  170 buildings intersecting elevated decks (e.g. `14_-6:66` under Route 80 at Stillman St),
  273 buildings intruding carriageways, and 26 overlapping-building boxes; normalises 24
  junction width stubs; moves 447 `p_pos` props + 351 trees to kerbs (codec roundtrip-verified);
  hides 276 elevated props and 770 freeway lamp masts (`lk` bit in `freeway.bin`, incl. Bristol
  Court `6461,-4548.9`); carving skips the outer 12 m of every deck so abutments meet grade.
  Known limit: the script reads the runtime-exported `sf-graph.json` (pass its path as the first
  argument; the default is a personal Windows temp path). That export is not stored in the
  mirror, so re-running pass 2 needs a fresh graph export from the site.
- `SanFranciscoCity`: busway tunnels (Transbay) get decks in `fixTunnels`; `groundAt` is level
  aware (0.3 m snap-up cap + highest deck below the car); `fixRoadWidths()` normalises
  disconnected width stubs; the tunnel shell is gated on the camera being inside the bore.
- `?audit=1` (hidden, lazily imported) adds the City Auditor: static whole-city detectors
  (road bumps/graph/props/intersections/collision coverage/multi-level stacks), centreline
  probes, autopilot physics probe drives, live telemetry, B-key mark, IndexedDB persistence,
  report UI, export/import and `window.__audit`; normal URLs load none of it. See
  `docs/city-auditor.md` for the API, detectors, seed-case status and measured counts.
- New tests: `tests/city-auditor.test.mjs` (detector unit checks + access gate).

## Toronto — built from hhaidar/toronto-simulator

- Built from upstream commit `f0db0261365f6f22b5fa933a2c11a40fd5dde26f` (latest master on
  2026-12-25; adds the smaller worker-built landmarks, level shop signs / Exhibition Place
  streets, faster load and versioned-file waiting) with integration patches (`src/app/player.ts`
  camera `__extCam`, `src/main.ts` `__torBoot = sim` for loading progress, synchronized
  streaming orientation in `simulation.ts`, desktop detail floors in `quality.ts`, and baked
  spawn-streamed facades in `workers/site.ts`, `world/city.ts`, `world/city-render.ts` and
  `world/aero-facade-stream.ts`; `scripts/toronto-simulator-extcam.patch`); see
  `docs/toronto-simulator-reference.md`. 2,037 files, 337.3 MiB (353.7 MB) including 286 baked
  facade tile files and 2 indexes; the build is lazy-loaded the same way as on
  toronto.formandelement.com (hashed `f/…` files; current main bundle `f/main.b1dffa45.js`,
  5.65 MB).
- Visual parity with the website: the rebuilt local site and live
  `https://toronto.formandelement.com/?ui=0&place=cityhall&weather=clear&season=summer&hour=15&clock=0`
  were captured side by side (`tor-cmp-local.png` / `tor-cmp-live.png`, 1280×720, headless
  Chrome, same GPU): same City Hall towers, TORONTO sign, pool reflections, trees, benches and
  people in the same places. The live build (`f/main.c9f080e2.js`) is produced in the site's
  own environment (its packed data hashes differ from a fresh Bun build of `f0db026`, and our
  main hash differs by the camera hook plus Bun version), so hashes are not comparable; the
  rendered model is. In-game the city is the same build inside the game's iframe (city-only
  mode hides people/vehicles), with the same auto quality ladder as the website.
- In-game check (rebuilt build `f/main.3412b5aa.js`): loads the real WebGPU city (spawn Queen St W
  beside Old City Hall), HUD `SHERATON CENTRE — QUEEN ST W`, city-only 0 people / 0 vehicles /
  2.74 M triangles / 662 draws, 44 FPS. The loader reads `sim.state.{loading, loadingLabel}` from
  `__torBoot` while the engine streams (Reading the map → Raising landmarks → Tracing the light →
  Hanging the sky → Opening the shops → Switching on the lights → Ready) and allows up to 300 s:
  a cold load through the Vite dev server took 146 s (the dev server stalled some parallel
  requests and the engine itself retried them; no file was missing), which the old 120 s limit
  cut off before the hook existed. Warm loads are ~35–60 s.
- Phones/tablets: `TOR_FRAME_PATH` leaves `device` to the engine's own detection, so phones and
  tablets run its `LEAN` pocket mode (lower quality-rung cap, memory cut-off guard, smaller crowd
  budgets) while computers keep the desktop profile. iPhone-UA emulation (393×852, DPR 3): loaded
  in LEAN mode, 0 errors / 0 missing / 0 failed.
- Quality hook: `sim.setQuality('auto' | 'performance' | 'balanced' | 'ultra')` (the site's own
  presets). `applySiteQuality` only calls it when the requested setting differs, avoiding needless
  calibration/reconstruction resets. That alone did not fix the measured desktop fall to rung 0
  (520×290 at 1366×768, `lod: 1.8`). The source patch now gives desktop Auto a rung-6 minimum
  (`lod <= 1`, scale >= 0.7) and holds Balanced at 6, accepting lower frame rates under load.
  Performance/Ultra and all handheld presets retain upstream limits. The patch also synchronizes
  player coordinates and streaming yaw/pitch with the external chase camera in the same frame.
- Desktop verification after the detail patch: 1366×768 headful Chrome, Auto held rung 6,
  `lod: 1`, internal render 960×538 for 20 seconds at rest and after driving approximately 360 m
  east along Queen Street. No runtime errors or missing responses. City frame rate ranged 24–46
  in this run; the separate car HUD reports its own frame rate. Screenshots show detailed
  façades, signs, trees and road surfaces. The moving capture includes smoke from car damage.
- Mobile loading evidence above uses Chrome with an iPhone UA and viewport, not a physical
  iPhone; it does not establish Safari/iOS compatibility by itself.
- Windows Playwright WebKit 27.2 lacks OffscreenCanvas and WebGPU in this installation.
  Manhattan reports its unsupported-browser message, SF fails its OffscreenCanvas initialization,
  and Toronto correctly shows the WebGPU requirement. These are failed city loads in this test
  environment, not successful Safari validation. The Manhattan host now surfaces `#stopped`
  immediately and treats its loading deadline as a failure instead of showing an unfinished city.
  A follow-up WebKit check passed: the host displayed the startup error and its “Choose another
  city” button returned to the picker.
- WebGPU required by the upstream engine; non-WebGPU browsers (or iOS before 26) get a clear
  loading-screen error with a way back to the picker.

## Making the mirrors lighter

- Nothing from the source sites is fetched at runtime. All three engines already lazy-load tiles
  / chunks as the camera moves, and the game turns off unused features (traffic, crowds,
  people, audio, site UI).
- `vercel.json` adds long-lived immutable caching for the hashed asset folders
  (`/toronto/f/*`, `/sf/r/*`, `/bikenyc/files/*`, `/bikenyc/code/*`, `/bikenyc/world/*`) so repeat
  plays only revalidate the small HTML files.
- The new **Quality** setting (default Auto) is applied live to all three engines and to the
  game's car renderer; Performance cuts the iframe canvas resolution to ~0.7× and the car canvas
  to 0.75×.
- Toronto's build is the largest (301.5 MB) because it ships the full production build of the
  upstream repo, including its credits/audio/assets. Trim `public/toronto/f/audio/` (9.8 MB) or
  `f/assets/loading/` (loading film, ~4 MB) in `scripts/build-toronto-site.mjs` if repository
  size matters; audio is muted in city-only mode, but leave it if you plan to re-enable sound.
