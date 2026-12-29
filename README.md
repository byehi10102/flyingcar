# AERO-V12 — Open-World 3D Flying Supercar

A browser-based open-world driving/flight sandbox: one red Aurelia V12 Stradale hypercar with
mechanically unfolding wings, a dense city built from real map data, and a single-file
production build.

Built with React 19 + Three.js + Vite.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173/ (the dev server binds all interfaces, so the LAN URL printed
in the terminal works from another device too).

## Production build

```bash
npm run build     # -> dist/index.html (everything inlined, 800 KB)
npm run preview   # serve the build on http://localhost:4173/
```

`dist/index.html` is a single self-contained file — it can be opened directly or dropped on any
static host.

## Smooth loading
- The loading bay is a plain 2D SVG/CSS screen (no second WebGL context): an animated blueprint
  supercar stage with scanner sweep, spinning wheels, road dashes, live stage text, percentage
  and progress bar. Only `transform` and `opacity` animate, so the motion keeps running while
  the city builds; `prefers-reduced-motion` is respected.
- Manhattan's minimap is drawn once and cached in `localStorage` (`minimap-v1-model` for the
  BikeNYC model, `minimap-v1-legacy` for the legacy city). Later page loads reuse the saved image
  and bounds instead of redrawing it. Bump the key version if minimap data or colours change.
- The React HUD state updates at ~10 Hz while the 3D render loop and physics stay at full rate.

## Graphics quality
**City streaming:** San Francisco waits for its spawn tiles, not unrelated background work.
Manhattan's embedded streamer follows the car's position, releases distant rendered tiles and
reuses its decoded world packs when revisiting. Toronto bakes its procedural building facades
into 143 spatial tiles per quality tier; city-only startup downloads and uploads only the tiles
intersecting a 1.9 km circle around spawn (950 m on handhelds), keeping its horizon visible.
The circle follows the chase camera, expands with altitude, and restores evicted tiles from their
content-hashed cached files when revisiting. Toronto still builds the shared base map, terrain,
landmarks and collision data at startup. Washington, D.C. builds only the ground/street tiles and
landmark near its spawn before the game starts; buildings, trees, props, signs and far tiles keep
streaming in around the car afterwards. Its bundle leaves out the open-dc player, traffic, people,
buses, metro, audio and UI modules entirely.

Runtime faults show a full-screen message with **Try again** and **Choose another city**. This
includes the host and same-origin city frames, unhandled rejections, reported engine errors,
graphics context loss, and failed same-origin script/image/stylesheet loads.

A slim **Quality** bar sits in the HUD (under the quick-action buttons) and on the city picker:
**Auto** (default), **Performance**, **Balanced**, **Ultra**. The choice is saved in
`localStorage` (`aero.quality`) and applied live without reloading the city (`src/quality.ts`):

| Setting | Car canvas (Three.js) | Manhattan (BikeNYC) | San Francisco (RideAroundSF) | Toronto | Washington, D.C. (Open DC) |
|---|---|---|---|---|---|
| Auto | DPR capped at 1.5 | site default ratio (1.5) | site's adaptive governor (low + slim on phones) | desktop detail floor at rung 6; native phone caps | adaptive tier: `low` on phones/tablets and low-power desktops, `medium` on other desktops; steps up/down with frame rate |
| Performance | 0.75× | ratio capped at 0.7 | governor `low` | preset `performance` | `low` tier |
| Balanced | 1× | ratio capped at 1.0 | governor `mid` | preset `balanced` | `medium` tier |
| Ultra | 2× | ratio 2.0 | governor `high` + 1.25 burn | preset `ultra` | `ultra` on desktop, `medium` on phones |

Auto is hands-off: each embedded engine keeps its own adaptive ladder and only the car renderer
uses a fixed DPR cap. Phones and tablets get each engine's own lighter mode automatically —
BikeNYC's `phone` tier (its lighter texture set is mirrored), RideAroundSF's `low` quality with
its memory-slim mode and small `.s.webp` textures, Toronto's `LEAN` pocket mode, and Open DC's
`low` tier (smaller view distance, 2048 shadow map, half textures, no MSAA or ambient occlusion)
— and no engine is forced to desktop quality on handhelds. Open DC's Auto governor measures the
frame rate: it steps up one tier after 10 s above 56 FPS and steps down after 3 s below 40 FPS.
Desktops with 4 GB of memory or less, or 4 CPU cores or less, start at `low`.

Very fast driving (above 120 mph) or flight (above 180 mph) temporarily trims render resolution
by at most 8% per dimension. Geometry and textures stay intact; slowing down restores normal
resolution. Toronto retains its normal output reconstruction and building-detail floor;
Washington, D.C. receives the same trim.

The host now uses separately cached JS/CSS and loads the car and Manhattan CityBuilder on demand.
Toronto/SF avoid the ~2.8 MB gzip Manhattan chunk. Toronto's `cityOnly=1` also avoids constructing
sound and distant traffic renderers/shaders already disabled in the game. See
[`docs/loading-optimization.md`](docs/loading-optimization.md) for measurements and limits.

## Cities
On first load a city picker shows a rendered snapshot of each city model. Click **Manhattan**,
**San Francisco**, **Toronto** or **Washington, D.C.** to load that world. `?city=manhattan`,
`?city=sf`, `?city=toronto` or `?city=dc` skips the picker for direct links. The picker snapshots
live in `public/cities/` and show the four city models (Washington, D.C. uses Open DC's own
Capitol image).

### Manhattan
The city is the actual Manhattan renderer and world packs served by https://bikenyc.netlify.app/, bundled
under `public/bikenyc/` and embedded beneath the supercar canvas. Its own WebGPU/WebGL renderer draws the
buildings, roads, trees, props and skies; this game supplies the camera pose (projected into BikeNYC's
coordinate frame) and keeps the supercar, physics, HUD and minimap on top.

Undo options (Manhattan only):
- `?siteCity=0` — disables the embedded BikeNYC renderer and draws the converted building packs
  (`public/models/bikenyc-city.bin`) with the original game renderer.
- `?legacyCity=1` or `VITE_CITY_MODEL=legacy` — restores the original procedural Manhattan city.

The embedded site runs with its traffic, parked/moving cars, crowds, bike/rider and other non-city systems
disabled (including the worker-built parked-car meshes/shadows), so only the detailed city and the player's
supercar remain. Solid street objects (trees, lamps, signals, signs, hydrants, racks, benches, kiosks, etc.)
are extracted from BikeNYC's packs + tree census into `public/models/site-obstacles.bin` and used for
collision; anything sitting inside or within 0.9 m of the carriageway is skipped so raw site points never
become invisible bumps. A soft contact shadow grounds the car in embedded mode, and the loading bar is
driven by the site's real asset/tile/system progress instead of a fixed 99%.

On iPhones/iPads BikeNYC switches to its `phone` quality tier (a lighter texture set from
`phone/*`); those files are mirrored too, so the phone tier loads without missing-file errors and
keeps trees, signs and street furniture.

BikeNYC also models the cities around Manhattan (Jersey City, Hoboken, Brooklyn, Queens, the Bronx,
Staten Island) as its low-detail "shore" land and buildings; the game's OSM dataset only covers
Manhattan. When the OSM land mask has no land at the car's position, `ManhattanCity` asks the running
BikeNYC engine (`world.footing`, via the same-origin iframe) whether that spot is land or water and
uses its ground height — so the car can land and drive there and the site's shore city is visible
around it. Water still behaves as water. The minimap stays Manhattan-only.

## Player car
The car is the **Aurelia V12 Stradale** from the user-supplied `aurelia-hypercar-3d.html`, ported into
`src/vehicle/aureliaCar.js` (same procedural geometry, canvas textures, paint/clearcoat, doors, lights
and four-stage wing rig). `src/vehicle/SupercarModel.ts` wraps it in the hierarchy the physics engine
expects: steerable/spinning wheels, crumpling body shells, door/wheel damage, the scorched core shown on
explosion, and the wing status names the HUD reads. The old decorative brake/thruster lights are
replaced by the Aurelia's own light system.

### San Francisco
The San Francisco world is the actual city renderer from https://ridearoundsf.com/, mirrored under
`public/sf/` (all 2,254 streamed world tiles plus its assets). It runs in the embedded iframe with the
scooter/rider, traffic, crowds, audio, HUD and other non-city systems disabled. The game camera drives
the site's `cameraman` hook directly in the site's world coordinates, so the city streams around the car
and the supercar, chase camera, wing transformation and HUD work exactly as in Manhattan.

SF physics queries the running world engine instead of a duplicate dataset: `groundAt` uses its terrain,
road-surface and bridge-deck heights (so Nob Hill slopes and the bay work), building collisions use its
wall/collider index (parked-car colliders removed because that feature is off), and building footprints
from each loaded tile provide rooftop heights for landing and altitude-aware collision. All vehicles
(traffic, parked cars, cable cars and streetcars) are removed; every building, tree and street-furniture
collider remains solid so the car crashes into anything. The SF minimap is generated from the site's road
graph and terrain heightmap; district names come from its graph (`NOB HILL — CALIFORNIA STREET`). Spawn is
on California Street at Nob Hill. Streaming is kept ahead of the car: a wider detailed radius (420 m near /
1,380 m mid, ahead-of-camera tile prefetch based on velocity) on desktop, and a lighter band on
phones/tablets (140 m near; no-wide mode limits the outer radius to 330 m); the loader waits for the spawn area of that band to settle
before clearing. The site's own governor picks quality (`low` + memory-slim on phones, its measured
tier on desktop); the Quality bar overrides it live. Tunnels (Stockton, Broadway, Geary, Presidio Parkway, …) have deck
profiles between their portal heights, an in-game concrete bore shell, and portals that follow the
loaded terrain; bridge/tunnel guard rails, corridor walls and parked-car/tile-seam colliders no
longer block or teleport the car, and low parallel decks no longer lift a car off the street beside
them. The mirror's completeness (2,254/2,254 tiles), REA inspection, quality hook and the
every-street audit are documented in `docs/mirror-verification.md`.

### Toronto
Toronto is the **actual Toronto city model** from
[hhaidar/toronto-simulator](https://github.com/hhaidar/toronto-simulator), built into
`public/toronto/` by `node scripts/build-toronto-site.mjs <checkout>` (pinned commit in
`scripts/toronto-simulator-pin.txt`). The upstream WebGPU engine (PlayCanvas + WGSL compute
shaders, 12,400 real buildings, landmarks, streets, trees, street furniture, weather, time of
day and seasons) runs in the embedded iframe beneath the supercar canvas. Integration changes
are recorded in `scripts/toronto-simulator-extcam.patch`: fly mode follows
`window.__extCam`, which our chase camera updates every frame, and `window.__torBoot = sim`
exposes the simulator while it loads so our loading screen shows the engine's real progress.
Player position and streaming direction follow the chase camera. Desktop Auto/Balanced preserve
building detail at rung 6 or higher, allowing lower frame rates under load.

`src/world/TorontoCity.ts` drives the game from the running engine: physics queries its collider
(`kindAt`, `ground`, `move`), building footprints provide roofs and vehicle collision, district
names come from `sim.state` (`SHERATON CENTRE — QUEEN ST W`), and the minimap is drawn from its
street graph. Spawn is on Queen Street West beside Old City Hall. As in the other cities the
city is shown without pedestrians, traffic, audio or site UI (`disableNpcs()` zeroes
`sim.peds/vehicles`, stops `sim.update`, caps crowd/fleet and mutes sound). The engine's `device`
query is left to its own detection, so phones/tablets run its `LEAN` pocket mode (lower rung cap,
memory guard, smaller crowds). Quality uses `sim.setQuality`; repeating the current setting
preserves calibration and reconstruction. Desktop Auto uses rungs 6–10, Balanced holds 6,
and Performance/Ultra retain upstream presets. Phone presets retain upstream memory limits.

**WebGPU is required** by the upstream engine (Chrome, Edge or Safari 26+, i.e. iOS 26+ on
iPhone/iPad); without it the
loading screen explains why and offers to pick another city. Everything else in `public/toronto/`
is the unmodified production build, including its `LICENSE.txt` and `CREDITS.md`.

Toronto Simulator License 1.0 requires the credit **“Based on Toronto by Houssam Haidar”** with
a link to the repository (shown in the city picker and README) and forbids violent use — read
`public/toronto/LICENSE.txt` before distributing.

`docs/toronto-simulator-reference.md` is the source-level guide for adding NPCs, pedestrians,
cars, weather, time of day, seasons and audio from the upstream repo (exact files, `sim.*`
methods and what to change in `disableNpcs()`); `docs/mirror-verification.md` records the
completeness and in-game checks for the other city mirrors.

### Washington, D.C.
Washington, D.C. is the real District city model from
[gregmiller00/open-dc](https://github.com/gregmiller00/open-dc) (pinned commit in
`scripts/open-dc-pin.txt`), built into `public/dc/` by
`node scripts/build-dc-site.mjs <checkout>`. The site's own changes are recorded in
`scripts/open-dc-integration.patch`: it bundles a lean entry (`src/main-dc.js`) with only the
external bridge, ground, grass, landmarks, buildings, trees, props, signs and bikeway modules,
loads only the low (320 px) or standard (640 px) texture set, logs recoverable asset load
failures as warnings, adds an auto-tier governor, and exposes `window.__dc` (`setQuality`, `groundAt`,
`isWaterAt`, `roofAt`, `inside`, `resolveVehicle`, `districtName`, `stats`) and
`window.__dcBoot` (stage, text, fraction, ready, error, tier) for the host game. The standalone
`public/dc/index.html` accepts `?q=low|medium|high|ultra` (fix one tier, skip the governor) and
`?debug` (log startup stages to the console).

DC world coordinates are game coordinates directly (x east, y up, z south, no transform). The
host feeds its chase camera to the site through `window.__extCam` and the site renders around it.
Physics queries the live engine: ground, sidewalks, water (Tidal Basin and Potomac), building
walls, roofs and landmark colliders all come from `window.__dc`; `resolveVehicle` runs open-dc's
own `Physics.push` collision pass. Spawn is on Pennsylvania Avenue NW facing the Capitol; the
minimap uses the site's full map image (`dc/ui/map/all.webp`), and district names come from its
`where` data. The site runs without the open-dc player, traffic, pedestrians, buses, audio or UI.

`public/dc/` holds about 396 MB of trimmed city data (ground, building, sign, prop, tree,
landmark, texture and navigation tiles) plus the 1.4 MB bundle. Open DC is MIT licensed; map data
is © OpenStreetMap contributors and DC OCTO (CC BY 4.0). The licence files are bundled in
`public/dc/` (`LICENSE`, `DATA_LICENSES.md`, `THIRD_PARTY_NOTICES.txt`) and the credit
**Open DC** is shown in the city picker.

Note: `dist/index.html` still needs the `dist/bikenyc/`, `dist/sf/`, `dist/toronto/`, `dist/dc/`,
`dist/models/` and `dist/cities/` folders next to it when served. `vercel.json` adds immutable
cache headers for the hashed engine folders and for `/dc/(data|ui)/`. All embedded city datasets
are third-party assets; check their licences before redistributing.

## Controls

| Input | On the ground | In the air |
|---|---|---|
| `W` / `S` | accelerate / brake-reverse | thrust / reduce thrust |
| `A` / `D` | steer | yaw left / right |
| `SPACE` | brake | airbrake |
| `SPACE` + `A`/`D` | handbrake drift | — |
| `↓` / `↑` | — | pitch up / pitch down |
| `←` / `→` | — | bank left / right |
| `F` | deploy / retract wings | deploy / retract wings |
| `R` | instant repair + respawn | instant repair + respawn |
| `H` | toggle the controls card | toggle the controls card |

Takeoff: deploy wings (`F`), accelerate past 74 MPH, hold `↓` to pitch up. Landing: level the
wings, keep the descent gentle, and touch down under ~185 MPH.

## Layout

- `src/App.tsx` — city picker flow, renderer, lighting, input bindings, game loop
- `src/cities.ts`, `src/components/CitySelect.tsx` — selectable cities and the first-load picker
- `src/physics/PhysicsEngine.ts` — driving, flight, collisions, damage, chase camera, telemetry
- `src/world/CityWorld.ts` — the city interface shared by all playable cities
- `src/world/ManhattanCity.ts` — BikeNYC Manhattan provider
- `src/world/SanFranciscoCity.ts` — RideAroundSF San Francisco provider (physics hooks + minimap)
- `src/world/TorontoCity.ts` — Toronto simulator provider (physics, minimap, engine host)
- `src/world/WashingtonDcCity.ts` — Open DC Washington, D.C. provider (physics bridge, minimap, loader)
- `src/quality.ts`, `src/components/SettingsBar.tsx` — global quality setting + UI and per-engine hooks
- `scripts/build-toronto-site.mjs` — rebuilds `public/toronto/` from a toronto-simulator checkout
- `scripts/toronto-simulator-extcam.patch`, `scripts/toronto-simulator-pin.txt` - the upstream source hooks + commit pin
- `scripts/build-dc-site.mjs` — rebuilds `public/dc/` from an open-dc checkout
- `scripts/open-dc-integration.patch`, `scripts/open-dc-pin.txt` - the open-dc source changes + commit pin
- `docs/toronto-simulator-reference.md` — guide to NPCs, pedestrians, cars, weather, time of day and seasons
- `docs/mirror-verification.md` — mirror completeness, REA inspection and in-game checks for all cities
- `docs/toronto-rea-findings.md` — earlier REA notes on the site's weather/time/NPC logic
- `src/world/CityBuilder.ts` — legacy city generation, colliders, elevated surfaces
- `src/world/ProceduralTextures.ts` — all canvas-drawn textures and the environment cubemap
- `src/vehicle/SupercarModel.ts` — player car wrapper (wheels, crumple, damage, wings, explosion core)
- `src/vehicle/aureliaCar.js` — Aurelia V12 Stradale model ported from `aurelia-hypercar-3d.html`
- `src/components/LoadingCar3D.tsx` — 2D SVG/CSS loading screen
- `src/components/SupercarAvionicsHud.tsx` — HUD
