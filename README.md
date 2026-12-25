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
- The loading bay is a plain 2D SVG/CSS screen (no second WebGL context). Only `transform` and
  `opacity` animate, so the loading animation keeps moving while the city build keeps the main
  thread busy.
- Manhattan's minimap is drawn once and cached in `localStorage` (`minimap-v1-model` for the
  BikeNYC model, `minimap-v1-legacy` for the legacy city). Later page loads reuse the saved image
  and bounds instead of redrawing it. Bump the key version if minimap data or colours change.
- The React HUD state updates at ~10 Hz while the 3D render loop and physics stay at full rate.

## Cities
On first load a city picker shows a rendered snapshot of each city model. Click **Manhattan**,
**San Francisco** or **Toronto** to load that world. `?city=manhattan`, `?city=sf` or
`?city=toronto` skips the picker for direct links. The picker snapshots live in `public/cities/` and
are real captures of the three city renderers.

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
1,380 m mid), ahead-of-camera tile prefetch based on velocity, and the loader waits for the wider spawn
area to settle before clearing.

### Toronto
Toronto is a self-contained local 3D model at `public/models/toronto-city.bin` (23 MB, generated by
`node scripts/build-toronto-model.mjs` from the Toronto open-data packs in `public/toronto/f/data/`),
drawn with the bundled Toronto texture pack (`public/toronto/f/small/textures/pack/`).
It contains 12,377 buildings with real wall/glass/trim colours, floor/bay dimensions and procedural
facade windows (incl. stacked CN Tower parts), 1,499 horizon blocks, layered street/sidewalk/grass/
lot/plaza/lake polygons, 47,776 road markings (lane lines, dashes, crosswalks), 1,491 road edges
(with elevated Gardiner decks), 19,004 trees, 8,704 lamps and the lake polygons. The game renders it
with plain Three.js WebGL inside the main canvas (`src/world/TorontoCity.ts`) — no iframe, no WebGPU,
so it works on Safari, phones and desktops alike. Collision uses the building footprints + elevated
deck edges; rooftops, water and district names (`TORONTO — QUEEN STREET WEST`) come from the same
model, and the minimap is drawn from its street graph. Spawn is on Queen Street West beside City Hall.

The mirrored site under `public/toronto/` is kept only as the source data/engine mirror and is no longer
loaded at runtime. The original WebGPU engine's weather/NPC notes remain in `docs/toronto-rea-findings.md`.

Note: `dist/index.html` still needs the `dist/bikenyc/`, `dist/sf/`, `dist/toronto/`, `dist/models/` and
`dist/cities/` folders next to it when served. All embedded city datasets are third-party assets; check
their licences before redistributing.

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
- `src/world/CityWorld.ts` — the city interface shared by both playable cities
- `src/world/ManhattanCity.ts` — BikeNYC Manhattan provider
- `src/world/SanFranciscoCity.ts` — RideAroundSF San Francisco provider (physics hooks + minimap)
- `src/world/TorontoCity.ts` — local Toronto 3D model provider (WebGL meshes, collision, minimap)
- `scripts/build-toronto-model.mjs` — packs the Toronto open-data files into `public/models/toronto-city.bin`
- `docs/toronto-rea-findings.md` — REA notes on Toronto's model, weather, time-of-day and NPC logic
- `src/world/CityBuilder.ts` — legacy city generation, colliders, elevated surfaces
- `src/world/ProceduralTextures.ts` — all canvas-drawn textures and the environment cubemap
- `src/vehicle/SupercarModel.ts` — player car wrapper (wheels, crumple, damage, wings, explosion core)
- `src/vehicle/aureliaCar.js` — Aurelia V12 Stradale model ported from `aurelia-hypercar-3d.html`
- `src/components/LoadingCar3D.tsx` — 2D SVG/CSS loading screen
- `src/components/SupercarAvionicsHud.tsx` — HUD
