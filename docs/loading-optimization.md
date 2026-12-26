# City loading and motion quality

These optimizations preserve the original city geometry, texture assets and stationary quality
presets. Toronto remains on its upstream WebGPU renderer; no WebGL2 fallback is planned.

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
