# City loading and motion quality

These optimizations preserve the original city geometry, texture assets and stationary quality
presets. Toronto remains on its upstream WebGPU renderer; no WebGL2 fallback is planned.

## GPU, RAM and load-time pass (2026-12-29)

These changes keep the city geometry, texture assets, quality presets and visuals. Nothing here
lowers draw resolution, streaming radius, LOD or texture size.

- **HUD glass without backdrop blur:** `.hud-glass` and the HUD, picker and mobile pills no
  longer use `backdrop-filter`. Blurring a live WebGL canvas makes the browser re-sample and blur
  the scene behind every panel each frame. The panels keep the same shape, border, highlight and
  shadow with a slightly more opaque dark fill (`rgba(11, 14, 20, 0.85)` instead of 0.72 + a
  12 px blur), so contrast stays the same and the blur work is gone in all four cities.
- **Supercar draw calls:** the Aurelia model has 537 meshes. `SupercarModel` now merges static
  opaque parts that share a material and vertex layout into one mesh per group. The wheels are
  moved out of the body tree before the merge, the door pivots are skipped by identity, and the
  wing rig parts are found by comparing transforms at wing progress 0 and 0.5. They and the 40
  crumple shells stay separate, so wing and door animation, paint changes and crash deformation
  are unchanged. The car drops from 537 to 315 meshes and the host
  overlay draws 250 instead of 472 calls per frame (measured); each city engine keeps its own draw
  calls.
- **Crumple buffers:** the 40 crumple shells keep their local-space vertex copy as one
  `Float32Array` (3 floats per vertex) instead of one `Vector3` per vertex. That covers ~120k
  vertices: about 1.4 MB instead of several MB of heap objects for the GC at startup. The camera
  math uses scratch vectors instead of two new `Vector3`s per frame.
- **Unused world textures removed:** `generateWorldTextures()` now paints only the 6-face
  reflection cube, which is all the car uses in every real city. The 11 facade/road canvas
  textures belonged to an old local Manhattan fallback and nothing read them, so their painters
  are deleted (about 360 lines). This removes about 11 MB of canvas pixel memory and the painting
  work they did on every start, and the texture module is much smaller.
- **Car built during city load:** the host now creates the texture set and `SupercarModel`
  before it awaits the city, so car setup overlaps the city frame's downloads and streaming
  instead of running after them. The shader precompile still runs once both are ready.
- **GPU context release:** one `release()` helper now owns renderer teardown for every exit from
  a city: the picker, another city, a fault that unmounts the frame, and a load error or retry
  (the `catch` path). It calls `renderer.dispose()` and then `renderer.forceContextLoss()`, so
  the car buffers, reflection target and MSAA buffers are freed at once instead of waiting for
  GC, and rapid city switching does not pile up live WebGL contexts. `public/game-fault.js`
  ignores `webglcontextlost` for canvases marked `data-aero-release="1"` (set only by that
  helper); a real context loss still reports.
- **Web fonts:** the Google Fonts stylesheet loads with `rel="preload"` + `onload` and a
  `<noscript>` fallback, so it no longer blocks first paint or the module script. `display=swap`
  is unchanged and the loading bay covers the short font swap.
- **Cache headers:** `vercel.json` serves `/models/(.*)` (Manhattan data, 12 MB) and
  `/cities/(.*)` (picker snapshots) with `public, max-age=86400`, so repeat visits within a day
  skip the download and the browser revalidates after that. These URLs are not versioned, so the
  rules do not use `immutable`.
- **D.C. boot:** `external.init` loads the street-name map (`MapData`: ~215 KB of JSON plus its
  grid index) in the background instead of awaiting it before any static module starts; district
  labels read "WASHINGTON, D.C." until it arrives. The ready hold is 4 idle polls (~0.3 s)
  instead of 9 (~0.6 s). `public/dc/app.js` was rebuilt from the pinned checkout with
  `scripts/open-dc-integration.patch`; its data files are unchanged.

### Checked in the preview browser (2026-12-29, Chromium, dev server, software GL)

- Picker (`/`): 0 elements with a computed `backdrop-filter` (13 before); the Google Fonts sheet
  loads as `preload` and becomes a stylesheet after load, so it is no longer render-blocking;
  heap 8.2 MB (8.8 MB before). FCP 0.47 s and DOMContentLoaded 1.0 s on a warm run (1.17 s and
  2.99 s on the cold baseline run), so the timing difference is only indicative.
- Host `/?city=dc` reached `ready` with no fault overlay and 0 blurred elements (11 before).
  Host renderer: 250 draw calls (472 before), 247 geometries (460 before), 335,766 triangles,
  19 textures, 42 programs. Car: 315 meshes (537 before), 33 of them merged, same 394,972
  vertices; the 40 crumple shells use a `Float32Array` local copy. The wing test (progress 0 → 1)
  moved 82 meshes, none of them merged. Before/after screenshots of the spawn view show the same
  car, lighting, HUD and D.C. street; the HUD panels are now solid instead of blurred.
- D.C. load in this VM: `start-to-city` 124.3 s and `start-to-ready` 151.5 s on a cold run,
  120.7 s and 136.2 s on a warm run, 120.6 s and 133.6 s on the final run (baseline 118.5 s and
  135.0 s). These single runs are within VM noise, so no load-time gain was measured here.
  Heap at `ready` in a fresh tab: 175.5 MB and 204.6 MB on two runs (baseline 211.3 MB); a
  reused tab reports 470–504 MB across navigations, so heap samples are indicative only.
- Releasing a city: dispatching `aero-game-stopped` on the running D.C. frame returned to the
  picker with 0 canvases, 0 iframes, 0 dialogs and no fault panel, so the intentional
  `renderer.forceContextLoss()` is not reported as a crash (checked again after the teardown
  helper was unified). The standalone `/dc/index.html?q=low` also reached `ready` with the
  rebuilt bundle.
- Limits: this VM has no hardware GPU. San Francisco and Toronto could not be loaded here
  (`?city=sf` reports a WebGPU device loss, `?city=toronto` reports WGSL `f16` not allowed); both
  upstream engines use WebGPU and neither was changed. Real-hardware frame rate, phones/tablets
  and the `vercel.json` cache headers in production were not checked. `npx tsc --noEmit`, the
  host build and the Node tests (including `tests/perf-budget.test.mjs` and
  `tests/game-fault.test.mjs`) pass.

## Changes

- Removed the single-file Vite output. Hashed JS/CSS can be cached independently; the car and
  Manhattan CityBuilder load on demand. Toronto/SF no longer fetch Manhattan's CityBuilder.
  Production output: HTML ~2 KB, shared JS ~263 KB gzip, car ~20 KB gzip, CSS ~10 KB gzip;
  Manhattan's CityBuilder is ~2.8 MB gzip. Previous embedded HTML was ~3.1 MB gzip.
- Toronto `cityOnly=1` skips soundscape construction, distant traffic GPU objects and their
  two compute/five material warmups. Near simulation warmup remains because it also constructs
  room solids, worksites and stalls; removing it wholesale could change the visible city.
- Browser Performance measures `aero:<city>:start-to-city`, `start-to-ready`, and `start-to-error`
  expose host loading stages. `city` means provider setup finished; Manhattan's iframe can still
  be loading at that point. `ready` is the playable handoff, not a percentage estimate.
- At very high speed, render scale can fall to 0.92, retaining at least 84.64% of the normal
  internal pixels. Driving starts the adjustment above 120 mph; flight above 180 mph. Small
  discrete steps, hysteresis and one-second checks limit reallocations; slowing down restores 1.
  Geometry LOD, texture assets and streaming radius are unchanged. Toronto output reconstruction
  resolution is unchanged. User quality selections remain active.

## Washington, D.C. (2026-12-28)

- **Lean entry:** `scripts/build-dc-site.mjs` bundles `src/main-dc.js` from the pinned open-dc
  checkout (1.43 MB minified) with only the external bridge, ground, grass, landmarks, buildings,
  trees, props, signs and bikeway modules. The upstream player, traffic, pedestrians, buses,
  metro, audio, life, road, signal and UI modules are not bundled. `public/dc/` holds 3,210 files
  (396 MB) of trimmed original data; traffic, people, bus, metro, life, road, places and per-tile
  minimap images are not copied. Recoverable asset failures in ground maps, far ground, tree
  planting, textures, landmark LODs and the building worker are logged with `console.warn`, so a
  missing or failed decoration does not trigger the fatal fault overlay.
- **Boot gate:** the iframe streams at 0.6× view distance and waits only for textures and the
  spawn tiles of the reduced view (up to 8 tile requests in flight, 200 ms build budget per
  frame). The loader reports the real tile fraction; buildings, trees, props, signs and wider
  rings continue streaming after `ready` (4 ms build budget per frame, 5 requests in flight).
  An idle hold of ~0.3 s (four idle polls at 80 ms) or a 90 s cap ends the wait.
- **Adaptive tiers:** Auto starts at `medium` on desktop, but at `low` on phones/tablets and on
  low-power desktops (4 GB device memory or less, or 4 cores or less). It steps up after 10 s
  above 56 FPS and down after 3 s below 40 FPS (5 s / 8 s settle windows). Manual Performance =
  `low`, Balanced = `medium`, Ultra = `ultra` on desktop and `medium` on handhelds (which never
  exceed `low` in Auto). Tier changes rebuild the site's post chain; textures reload only when
  switching between `low` (320 px, anisotropy 2) and the 640 px tiers (anisotropy 4). The host's
  speed-based motion scale (0.92–1) is forwarded through `__aeroMotionScale`, the same as San
  Francisco, and scales only the post-chain resolution.
- **Collision sweep:** `resolveVehicle` integrates from the previous resolved position in steps
  of at most 0.45 m and applies open-dc's `Physics.push` (2 iterations) after each step. This
  replaces per-frame interpolation that could pass through a thin building wall when the car
  covered more than about 2.4 m in one frame. If the resolved start is already inside a
  footprint, `Physics.free` finds open ground nearby so the car is not trapped behind the walls.

### Checked in the preview browser (2026-12-28, Chromium 1024×693, dev server)

- The host `/?city=dc` reached `ready` with no game-fault overlay and no failed requests, and
  showed the DC street behind the supercar, the DC minimap, the telemetry strip
  (`PENNSYLVANIA AVENUE NW — AT 13TH STREET`, `DRIVING`), the 4-city picker at 2×2, and the
  quality bar switching a running frame from Auto (`medium`) to Performance (`low`, 320
  textures). Spawn was `(500, -659)` on `ROAD` at 3.76 m and driving with `W` moved the car along
  the road.
- The final bundle (after review cleanup, 3,210 files, no `places.json`) was checked at
  `/dc/index.html?q=low`: `ready` at fraction 1 on the `low` tier, 141 resource requests with no
  failed response status, water at `(-396, 180)` returning `WATER` at 2.74 m, roof at
  `(312, -760)` returning 44.5 m, district `PENNSYLVANIA AVENUE NW — AT 13TH STREET`, and an 8 m
  wall sweep that stopped at z = -750.31 with an outward normal, outside the footprint (the old
  interpolation ended at z = -756 inside the building). Live tier switches on the running frame:
  Performance → `low` (320 textures), Ultra → `ultra` (640 textures, view 1.6), Auto → `medium`
  (640 textures, view 1.0). `window.__dc` exposes only `ready`, `mode`, `setQuality`, `groundAt`,
  `isWaterAt`, `roofAt`, `inside`, `resolveVehicle`, `queryObstaclesNear`, `districtName` and
  `stats`. `npx tsc --noEmit`, the host build and the Node test files pass.
- Limits: this VM's browser rendered the two WebGL canvases at well under 1 frame/s, so frame rate,
  high-speed driving, collisions in motion, and phones/tablets could not be measured here. The
  ≥1280 px 4-column picker layout was checked by CSS only, not by screenshot. Water sinking at
  DC's 2.74 m level, the inside-building escape path and live 40 FPS tier drops were not run at
  runtime (they need a sinking car, an inside start, or a steady low frame rate). Toronto was not
  rebuilt or retested in this session.

## Measurement limits

The previous production cold-load probe took 179.6 s on the test desktop and its repeat load
189.4 s. These are diagnostic single runs, not stable benchmarks; the browser's GPU contention,
shader caches and ongoing streaming vary. Do not claim a percentage speedup from a localhost
comparison. Measure production again after deployment with the same viewport and machine.
The optimized localhost production run took 207.9 s cold / 194.5 s repeat, with no failed asset
responses or runtime errors. It requested no Toronto audio and retained 2,863,515 triangles at
spawn, matching the baseline. This run does not demonstrate a startup-time improvement;
city construction/compilation still dominates and needs the next measurement-led iteration.

Toronto retains its WebGPU renderer. No WebGL2 fallback is planned; the district export is an offline fidelity experiment.
Physical iPhone testing remains necessary. Keep static and moving street-level/flight comparisons
as acceptance gates before enabling any new renderer or geometry format for players.

## Spawn streaming and recoverable errors (2026-12-26)

- **San Francisco:** Entry waits for the spawn tile band (`world.settled` plus all spawn tiles
  built) instead of unrelated background prefetch keeping `world.busy` non-zero. The existing
  speed-led streaming focus still moves the detailed tile circle with the car and widens it with
  altitude.
- **Manhattan:** The embedded BikeNYC renderer receives the car's local position as its streaming
  focus (`__siteCtx.eye`), so its visible tile circle and world-pack prefetch follow the car
  instead of the parked rider. Distant rendered tiles are removed by its own tile streamer; host
  local collision/world chunks also dispose near and far meshes beyond `FAR_R + 480 m` and
  rebuild from the decoded map on revisit.
- **Toronto:** `scripts/bake-toronto-facades.mjs` runs the pinned upstream worker logic at build
  time and writes the non-horizon procedural facade vertex/index streams and wall IDs, including
  terrain cuts, as 143 content-hashed tiles per tier. City-only startup skips allocating and
  transferring those arrays in the worker and downloads only tiles intersecting the spawn circle:
  desktop 1900 m (84/143 tiles, 12.99 MB of 19.93 MB) and phone 950 m (41/143 tiles, 6.03 MB of
  17.58 MB). The circle follows the chase camera, expands by up to 1200 m with altitude, removes
  GPU meshes beyond radius + 320 m, and restores evicted tiles from their cached files (or
  session Blobs if the main-thread fallback built them). Horizon, terrain, collision data and
  shared buffers remain global. Upstream still builds all global records and collision/material
  data before `addCity`; this is not yet a spawn-only network load for the whole model.
- **Errors:** `public/game-fault.js` runs before React and in each city entry. It catches host and
  same-origin frame exceptions, unhandled rejections, same-origin script/image/stylesheet
  failures, graphics context loss, `console.error` reports and Vite preload errors; embedded
  engines forward the first fault to the host. The first fault shows "Game interrupted" with the
  message, **Try again** (reload) and **Choose another city** (picker), makes the rest of the
  page inert and stops the city. The host animation loop also stops if its subtree was removed
  before React's passive cleanup, avoiding post-fault access to the detached city realm.

### Verified (2026-12-26, Windows headless Chrome, localhost)

- Live fault injection in each embedded city frame showed the panel with the injected message,
  removed the city iframe, and returned to the picker. After the animation-loop guard, Toronto
  and Manhattan page errors contained only the injected fault. Unit test
  `tests/game-fault.test.mjs` covers first-fault relay and handler wiring in all four entry pages.
- Toronto streaming probe: 84 tile files requested at spawn; moving on land to (-1100, -537)
  raised it to 86; a debug flight camera at 900 m raised it to 98; returning to spawn re-requested
  evicted tiles (116 distinct tiles, 122 requests). No runtime fault during the trip; screenshots
  show the restored City Hall frontage and the aerial view over the west end. The standalone
  streamed build (`toronto/index.html?ui=0&cityOnly=1&place=cityhall…`, 122.9 s, 2.17 M triangles)
  and the live website (137.2 s, 2.64 M triangles) were also captured side by side
  (`tor-cmp-stream-local.png` / `tor-cmp-live.png`): same City Hall towers, TORONTO sign, pool
  reflections, arches and benches, differing only in auto-quality render size (896×504 vs
  640×360).
- Manhattan embedded probe (`__fw.stats()`): at spawn 9 world packs, 173 flat tiles, 4.02 M tile
  triangles / 186.2 MB; moving east set the streaming eye from local (-386, -1329) to
  (512, -1536) and raised packs to 12; after returning to spawn the eye returned, the same 12
  cached packs were reused, and flat tiles grew to 232 with 0 waiting and 5.07 M tile triangles
  / 234.1 MB. Screenshots at both locations retain detailed street geometry. Renderer triangle
  counts in this headless WebGL run vary with BikeNYC's own adaptive quality (they also drop at
  idle), so tile statistics are the stability gate.
- San Francisco probe: spawn readiness reached without the previous background-busy deadlock;
  roundtrip teleport and fault injection + recovery passed. The production `vite preview` build
  reached playable SF in 42.0 s; an injected frame fault showed the panel, removed the iframe,
  logged only that injected error and returned to the picker.
- `tests/facade-stream.test.mjs` covers remembered chunks, baked-file downloads, size/HTTP
  errors, spawn upload, altitude expansion, eviction, cache roundtrip and teardown. Host and
  upstream `tsc`, city flow, quality, loading metric, SF and Toronto build/startup tests pass.
- Limits: no physical iPhone/Safari WebGPU verification; startup time was not re-benchmarked
  (the spawn tile gate waits for 84 desktop files before ready); headless frame pacing is not a
  performance measurement.

## Verified first milestone

- Production picker requested neither the car chunk nor CityBuilder. Only the shared host
  script was requested before city selection.
- Fixed-camera desktop Toronto check: stationary 960×538, injected high driving speed 880×494,
  recovery 960×538; all three held rung 6 / geometry LOD 1. Soundscape and far traffic objects
  were absent. No runtime errors. Side-by-side screenshots retain signs, facades, trees and roads;
  the high-speed image is slightly softer, as intended. The injected velocity tests the actual
  host/render path without changing the scene; it is not a high-speed collision/streaming audit.
- The original worker exported four civic landmarks offline with 21 buffers and both detail
  levels preserved byte for byte. See [toronto-district-prototype.md](toronto-district-prototype.md).
  This remains a prototype outside the player asset path until visual/material integration passes.
