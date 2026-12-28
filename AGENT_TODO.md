# Agent TODO - City/World Overhaul

## Current goal: real Toronto model from GitHub, verified mirrors, quality bar, 2D loader

### Done (2026-12-28): Washington, D.C. city and San Francisco re-mirror
- [x] Washington, D.C. playable from the pinned open-dc model: `public/dc/` (3,210 files, 396 MB, lean entry built by `scripts/build-dc-site.mjs` + `scripts/open-dc-integration.patch`), picker card with Open DC / OSM / OCTO credit, `?city=dc`, direct world coordinates, `window.__dc` bridge (ground, water, roofs, inside, walls, district, stats), multi-step `Physics.push` collision sweep with inside-building escape, auto tier governor (low/medium/high; starts low on phones and low-power desktops), live Quality mapping (Performance low, Balanced medium, Ultra = `ultra` tier on desktop / `medium` on phones/tablets), tier-only texture loads, reduced boot view and warning-only recoverable asset loads. `PhysicsEngine` water sinking now offsets from `world.waterY`. Tests: `tests/dc-city.test.mjs`, updated `tests/quality.test.mjs` and `tests/game-fault.test.mjs`; docs: README, `docs/loading-optimization.md`.
- [x] San Francisco mirror refreshed from live `ridearoundsf.com` build `846f5e542d`: `public/sf/r/846f5e542d/` with `assets/index-CcxuHPv6.js`, 69 asset files and 0 unresolved chunk/style references; 183 static files byte-identical to the Dec-23 mirror, 4 new data files (`credits.json`, `journey/search.bin`, `journey/firms.bin`, `guide/lanes.bin`). All 2,254 live tiles equal the unpatched git copy (`0489e6a`), so the patched tiles/graph and `freeway/freeway.bin` stay valid. Wrapper, tests and scripts point at the new build; `r/d00dbeec96/` removed. Docs: `docs/mirror-verification.md`.

### Done (2026-12-26): spawn streaming and recoverable faults
- [x] `public/game-fault.js` installed before React and in all three city entry pages: first host/iframe exception, rejection, failed asset, context loss, engine `console.error` or preload error shows "Game interrupted" with Try again / Choose another city, stops the city and removes its iframe. Live frame fault probes + `tests/game-fault.test.mjs` pass; host loop now exits when its subtree is detached before React passive cleanup.
- [x] SF gates entry on the spawn tile band (`world.settled`, `total > 0`, `done === total`) instead of unrelated background `world.busy`; existing speed-led streaming focus remains. SF spawn readiness + roundtrip + fault recovery probe passed.
- [x] Manhattan embedded BikeNYC streamer follows the car (`__siteCtx.eye`), packs 9→12 on a move east, returned spawn with 12 cached packs and 232 flat tiles / 5.07 M tile triangles / 0 waiting; host local world disposes near/far meshes beyond `FAR_R + 480 m`. Live probe + screenshots pass.
- [x] Toronto facades baked at build time into 143 content-hashed tiles per tier (`scripts/bake-toronto-facades.mjs`, `scripts/toronto-facade-stream.ts` in the pinned upstream patch). City-only startup downloads only the spawn circle: desktop 84/143 tiles (12.99 MB), phone 41/143 (6.03 MB); circle follows camera, widens with altitude, evicts beyond radius + 320 m and restores cached tiles. Live probe 84→86 (move)→98 (fly)→116 distinct/122 requests (return) passed.
- [x] WebGL2 fallback explicitly cancelled in docs; Toronto stays on upstream WebGPU. `scripts/toronto-simulator-extcam.patch` resynchronized with all 12 modified/new upstream files.
- [x] SF street/sidewalk flatness pass: `scripts/flatten-sf-streets.mjs` rebuilds the 67×67 tile height grids from `world/graph.bin`, projecting each surface street's centerline grade across its carriageway + sidewalk band (hills keep their longitudinal grade; lateral DEM tilt removed). 1,966 tiles rewritten, byte-reproducible; flat-road sidewalk cliffs 2,406 → 648 (73% fewer), 8 previously severe hillside tiles (up to 34 hits each) → 0; seams unchanged. Before/after screenshots at 30th St, 15th/Noriega, Laguna Honda, Kensington, Baden/Circular, Twin Peaks and Bayshore; new `tests/sf-streets.test.mjs` passes with `tests/sf-city.test.mjs`. Docs: `docs/mirror-verification.md`.
- [x] Hidden City Auditor (`?audit=1`, lazily imported): static detectors (road bumps, graph joins/coverage, prop placement, building/road intersections, collision coverage, multi-level stacks), centreline + autopilot physics probes, live telemetry, B-key mark, IndexedDB persistence, report UI with verdicts/filters/screenshots, export/import, deep links (`&flag=<id>`) and `window.__audit` API. Docs: `docs/city-auditor.md`; tests: `tests/city-auditor.test.mjs`.
- [x] SF pass 2 + open-set fixes (loop 2): σ28/35/45 crest smoothing + crossing blend + σ4 profile/grid spatial anti-alias (crest-kink 316→66→21 hairpin ripples), tile-bounds edge filter + inBounds/cut-node gates (dead-end-water 35→0, dangling-elevated 2→0, heading-mismatch 6→0), runtime `pruneIsolatedRoads()` (unreachable 17→0), 3×3 near-tile collidable gate (building-no-hitbox 40→0), pass-2 cross-tile prop dedupe hiding 21 overlapping props (prop-overlap 19→0), join anchors/pins/carve margin (join 279→0), building-overlap 3D/tier rules + 26 boxes removed (228→0), width stub normalisation (108→0), 170 deck + 273 road buildings removed, 447 props + 351 trees moved, 276+21 props hidden, 770 masts hidden; level-aware groundAt (0.3 m), Transbay tunnels. Verified headless: static 25 flags (crest-kink 21, deck-mismatch 3, prop-through-deck 1); normal URL hides audit.

### Done (2026-12-25)
- [x] Toronto is built from https://github.com/hhaidar/toronto-simulator (commit `f0db0261…`, `scripts/build-toronto-site.mjs`) into `public/toronto/` (1,749 files, 301.5 MB); old local `toronto-city.bin` model and generator removed
- [x] Two upstream hooks (`scripts/toronto-simulator-extcam.patch`): `src/app/player.ts` fly-mode camera follows `window.__extCam`; `src/main.ts` sets `window.__torBoot = sim` while loading so the loader shows real `state.{loading,loadingLabel}` progress (300 s limit for cold 300 MB + WebGPU loads); district names from `__sim.state` (`SHERATON CENTRE — QUEEN ST W`), minimap from `world.streets.edges`; rebuilt main `f/main.3412b5aa.js`
- [x] City-only mode (`TorontoCity.disableNpcs()`): peds/vehicles 573/327 → 0/0, draws 824 → 579; verified in-game on Queen St W at City Hall
- [x] Quality settings bar (Auto default / Performance / Balanced / Ultra) in HUD + city picker, persisted in `localStorage` (`aero.quality`), live per engine (`src/quality.ts`): car DPR, BikeNYC `quality.ratio` + resize, RideAroundSF `scoot.ctx.governor.pick/burn`, Toronto `sim.setQuality` — all four verified live in headless Chrome
- [x] Loading screen redesigned: evergreen 2D SVG/CSS blueprint supercar stage (scanner, wheels, speed lines, road dashes), city name, status, shimmer progress bar, error card; no WebGL
- [x] Mirrors verified (`docs/mirror-verification.md`): SF 2,254/2,254 tiles + 57/57 referenced assets; Manhattan 802-entry manifest with only disabled-feature files absent (audio, phone, people/colour.avif); both load in-game with zero missing requests; REA `inspect_web_page` evidence for the SF game page
- [x] Live SF drift noted: live site now serves `assets/index-XewMsw2v.js` vs mirrored Dec-23 `index-CO8NRnMx.js`; direct access blocked by ISP at check time, mirror not re-downloaded
- [x] `docs/toronto-simulator-reference.md`: NPCs, pedestrians, cars/streetcars, weather, time of day, seasons, audio, quality, known limits; attribution "Based on Toronto by Houssam Haidar" added to picker/README; `vercel.json` immutable caching
- [x] `tsc --noEmit` + `vite build` pass; in-game screenshots: Toronto, San Francisco, Manhattan, loading screen, picker
- [x] SF every-street audit + fixes (`src/world/SanFranciscoCity.ts`, `docs/mirror-verification.md`): 277 blocks / 22,836 edges / 554,859 samples — collisions 588 → 10 (4 non-drivable busway tunnel interiors, 5 toll-plaza guard nudges ≤0.41 m, 1 6-cm wall nudge), bridge-height mismatches 9 → 1; tunnel decks + bore shells for Stockton/Broadway/Geary/Presidio/MacArthur/San Jose Ave; guard rail / corridor ownership / parked-car & seam colliders / low parallel deck ground ownership fixed; all four tunnels driven full throttle, hull 100 on TUNNEL ground
- [x] Handheld asset/loading fixes: mirrored 45 BikeNYC phone files plus people colour and all 67 SF small WebP textures; native handheld profiles, SF 140 m settle radius (330 m effective outer radius), 300 s load budgets, scrollable city picker. Chrome iPhone emulation loaded all three cities without recorded errors. Physical Safari/iPhone remains unverified.
- [x] Toronto desktop detail priority (user requested): Auto rungs 6–10, Balanced rung 6; preserve upstream handheld memory caps and Performance/Ultra presets. Clamp saved quality and transitions; skip redundant quality resets. Synchronize external camera/player and streaming orientation. Built main f/main.f4b939c6.js; original city assets retained.
- [x] Toronto visual check: Auto stayed at 960×538 and lod 1 (previously 520×290/lod 1.8) at rest and after ~360 m driving, 24–46 city FPS, no runtime errors or missing responses. Detail/reset/phone-cap tests added. SF timeout now reports failure instead of entering an unfinished city.
- [ ] Physical iPhone Safari verification: need device/iOS version and exact error if problems persist.
- [x] Windows WebKit diagnostic: OffscreenCanvas/WebGPU unavailable; Manhattan/SF cannot load here and Toronto shows its requirement. Surface Manhattan's embedded startup error and fail its timeout explicitly; regression checks cover both paths. Do not label this a Safari pass.

### Follow-ups
- [x] First lightweight-city milestone: split cached host/car/Manhattan bundles; Toronto/SF avoid ~2.8 MB gzip CityBuilder. Add Performance API loading markers. Toronto cityOnly skips sound/far-traffic initialization and shaders while retaining coupled static-world setup.
- [x] User requested only a slight quality reduction at extreme speed: cap temporary resolution scale at 0.92, with hysteresis/one-second checks, normal resolution restored when slowing. Preserve texture/geometry detail and Toronto output/LOD. Fixed-camera injected-speed check passed 960×538 → 880×494 → 960×538.
- [x] Offline district prototype using original Toronto worker: four civic landmarks, 21 exact buffers, both LODs/material metadata roundtripped; ~1.23 MB gzip. Not integrated into gameplay; see docs/toronto-district-prototype.md.
- [x] User ruled out a WebGL2 fallback. Keep Toronto's original WebGPU renderer; prioritize spawn-centered streaming and visible error recovery instead.
- [ ] Re-mirror SF from the current live build when network access allows (compare `world/index.json`)
- [ ] Optional: re-enable Toronto people/traffic behind a toggle (see `docs/toronto-simulator-reference.md` for the exact switches + collision caveats)
- [ ] Optional: trim `public/toronto/f/audio` (9.8 MB) / loading film (~4 MB) if repo size matters

---

## Previous goal: use the imported real-data Manhattan model as the 3D city, drivable with the same supercar controls

### Port real Manhattan (manhattan-open-world-environment.zip)
- [x] Copy model modules + dataset into `src/manhattan/{world,data}` (roads, buildings, terrain, landmarks, props, collision, materials, hoods)
- [x] `src/world/ManhattanCity.ts` adapter: chunk streaming, road/bridge surface queries, polygon collision, rooftop landing, water, district/street names, spawn on a real street, minimap image
- [x] `CityBuilder.ts` now re-exports the real city (old procedural city removed)
- [x] Physics drives on real road decks via `net.surface` (bridges included); building collision uses real footprint polygons; chase camera avoids building interiors
- [x] Spawn computed on the closest real street to Times Square, aligned with traffic
- [x] App: async dataset loading screen, per-frame chunk streaming, same key bindings (WASD/Space/F/R/arrows/H)
- [x] HUD minimap renders the real Manhattan land/parks/roads map with live player arrow
- [x] `tsc --noEmit` passes; `vite build` passes (single-file dist ~4.5 MB with dataset)
- [x] Headless in-browser visual verification: spawn on West 44th St (Times Square), W-drive accelerates to ~15 MPH in gear 1 with AGL 0 on the road; minimap shows real Manhattan
- [x] Street-level check: model already has lane markings, crosswalks, arrows, green bike lanes (OSM), curbs, lamps, signals — muted the neon storefront sign palette for realism

### Midtown street-defect cleanup (verified with top-down + street-level screenshots)
- [x] Root cause of black blobs at intersections: junction discs & corner fillets in `roads.ts` were triangulated with inverted winding (back-face culled from above) — reversed, so junctions render as asphalt
- [x] Removed procedural potholes from the asphalt shader; softened patch/crack darkening; manholes/drain grates toned to asphalt-gray
- [x] Street furniture no longer spawns on the carriageway: OSM props (signals, lamps, bus shelters, hydrants, benches, racks, baskets, meters) are shifted to the nearest sidewalk edge; signal/lamp arms reach over the road, bus shelters open toward it
- [x] Muted neon storefront sign palette
- [x] Rail-like structure identified as the Park Avenue Viaduct around Grand Central: verified aerial/side/deck views — continuous curved deck, parapets, piers, lane markings; no malformed geometry remaining
- [x] Dev-only `window.__dbg` teleport/camera hook for visual verification (excluded from production)
- [x] `tsc --noEmit` + `vite build` pass after cleanup

### Sidewalk ground model overhaul (every-street audit, 2026-12)
- [x] Diagnosis: bumpy sidewalks = old `groundRoadY` winner-takes-all flip at `half+4` (hard road→DEM crease, 239k creases/2,023 streets); sidewalks climbing facades = DEM-vs-deck disagreement up to 21.8 m (relief, wrong-street latches on Audubon/expressway, 1st Ave/ramp, W 155th dup ways)
- [x] New `groundRoadY` continuous segment voting: eligible non-bridge, non-positive-layer, non-bored-tunnel segments vote by distance with a smooth upper fit to local DEM (full through +5.5 m, tapering to zero at +12 m); average deck votes blend back to DEM according to per-way coverage, preventing a single winning-road switch or dense polyline nodes from saturating coverage. No arbitrary nearest-road fallback. Prism outer follows its owning deck (`wallSide`), with the outer wall extending down to terrain.
- [x] Terrain mesh, normals, `surface()` off-road fallback, portal-wall tops all read `groundRoadY` (+`SIDEWALK` where a surface is implied); prop/landmark bases use `net.groundRoadY(...) + SIDEWALK`
- [x] Verification: `tests/sidewalk-audit.mjs` (2,533 streets/39,436 segs, `AUDIT_MODE=old` replays the pre-fix rule) — visible-band steps >0.5 m down ~28×, band-vs-street p90 1.70→0.48 m, seam >0.5 m 3,764→3,436, big lateral steps >2 m 28,408→13,040; cross-sections in `tests/sidewalk-cross-sections.png`; `road-network`/`roads`/`signals`/`city-roads-audit` tests + `vite build` pass
- [x] Residual (data conflicts, not model bugs): duplicate ways with 7.4 m height offsets (W 155th), elevated-surface ramps where DEM sits below the ramp (Battery portal, Henry Hudson), Tudor City cliff — terrain now walls at the band edge instead of tilting the sidewalk
- [x] Visual follow-up from in-game screenshots: the original fix still left the separate terrain-generation fault untouched. `loadWorld()` was inflating all inland DEM heights by 42% and adding multi-metre sine/noise rolling hills. Removed that invented relief; retain source DEM elevations plus isolated-structure cleanup, so genuine hills/cliffs remain but Midtown blocks no longer roll.
- [x] Follow-up full-network audit: still 2,533 streets / 39,436 segments. Across all street-side rays (`half+1`..`half+16`), >0.5 m steps fell 100,370→61,618 (39%) and >2 m fell 13,040→7,054 (46%) versus the previous blended-DEM build. In the actual sidewalk band (`half`..`half+6`), >0.5 m steps fell 76,625→2,208 (97%) and >2 m fell 12,857→844 (93%) versus the legacy nearest-road rule on the same source DEM. DEM-sourced band-vs-deck p90 improved 0.479→0.251 m; prism tilt p99 0.150→0.098 m. `tests/sidewalk-audit.mjs` now asserts network coverage and severe-step ceilings; cross-sections and defect coordinate list regenerated.
- [x] Coordinate verification: `tests/verify-audit-coords.mjs` — all 303 current worst-spot records pass projection round-trip, lat/lon label, street identity, rendered-land, defect-reproduction, bbox checks (table: `tests/verified-defect-coordinates.md`); `tests/minimap-correspondence.mjs` — minimap px/py (HUD + renderer code paths, full and compact) round-trip to world x/z, coordinates exist as land/road ribbon in the 3D world, minimap strokes cover points on drawn streets, land fill matches `landAt` — 46/46 (including both screenshot HUD coordinates; visual: `tests/minimap-correspondence.png`)
- [x] Diagnosed the “hexagonal” pavement look as shader-only: the rotated 1.55 m hash-tile/joint pattern added strong per-cell brightness and dark pseudo-bevels to a flat mesh. Replaced it with low-contrast concrete noise; sidewalk slab top geometry follows its owning road deck, guarded by `tests/roads.test.mjs`.
- [x] Current citywide visual audit: 1,811 local-road street groups, 8,900 ways, 22,396 segments; 475,014 walkable-slab samples, max rise 0.27 m per 2 m and zero intervals over 0.50 m. Separate adjacent 4 m terrain audit: 44,520 profiles / 2,541,040 samples; the heatmap `tests/sidewalk-visual-audit.svg` explicitly shows terrain outside the slab, not slab defects.
- [x] Direct WebGL capture at Times Square / West 44th (HUD map 77,147): old tile-like pavement is absent in current low-angle and overhead renders (`.tmp-vision/tile-fix-curb-close.png`, `.tmp-vision/tile-fix-walk-top.png`). Citywide geometry metrics are clean for the slab; larger adjacent-terrain residuals remain around hillside/stacked-deck sources and are not claimed as visually resolved.
- [ ] Height-fit follow-up (2026-12): replaced the single-reference switch with continuous per-way segment votes, a smooth +5.5 to +12 m upper fit, and explicit positive-layer exclusion. Near-mesh vs point-query deltas are now 0.170 m at West 155th `(3882.8,-8020.9)`, 0.191 m at the adjacent stacked-deck transition `(3894.8,-8013.9)`, and 0.939 m at Riverside Drive `(3562.9,-9812.8)`. The refreshed full-network audit reports crease p99 1.762 m / max 6.159 m, with 1,207 visible-band steps over 0.5 m and 24 over 2 m. Controlled WebGL views show the West 155th car on the owning sidewalk slab and Riverside’s grade-separated roadway, with no unambiguous visible sidewalk defect; residuals remain around steep/stacked decks, so keep this under review rather than calling it fully resolved.

### Known shortcuts / follow-ups
- Tunnel ceilings are not modeled in physics (`ceilingY` always null).
- Piers are visual; driving off a pier edge counts as water.
- Old procedural-city phases below are superseded by the real-data port.

---

## Previous goal (superseded): procedural city polish

### Water / artifacts
- [x] Animated darker water, quay edges, reduced specular blotches, no skyline towers in water

### Bridge & street network
- [x] Bridge boulevards at z = 0 / z = -560 with cleared corridors, intersections, centerlines, sidewalks
- [x] FDR clearance, no viaduct pillars in intersections

### Minimap & telemetry
- [x] Minimap wired to telemetry position/heading; CityWorld.update in render loop
