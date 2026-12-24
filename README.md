# AERO-V12 — Open-World 3D Flying Supercar

A browser-based open-world driving/flight sandbox: one black Lamborghini-style supercar with
mechanically unfolding wings, a dense NYC-inspired city built from instanced geometry, and a
single-file production build.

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

## Cities
On first load a city picker shows a rendered snapshot of each city model. Click **Manhattan** or
**San Francisco** to load that world. `?city=manhattan` or `?city=sf` skips the picker for direct links.
The picker snapshots live in `public/cities/` and are real captures of the two city renderers.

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

### San Francisco
The San Francisco world is the actual city renderer from https://ridearoundsf.com/, mirrored under
`public/sf/` (all 2,254 streamed world tiles plus its assets). It runs in the embedded iframe with the
scooter/rider, traffic, crowds, audio, HUD and other non-city systems disabled. The game camera drives
the site's `cameraman` hook directly in the site's world coordinates, so the city streams around the car
and the supercar, chase camera, wing transformation and HUD work exactly as in Manhattan.

SF physics queries the running world engine instead of a duplicate dataset: `groundAt` uses its terrain,
road-surface and bridge-deck heights (so Nob Hill slopes and the bay work), building collisions use its
wall/collider index (parked-car colliders removed because that feature is off), and building footprints
from each loaded tile provide rooftop heights for landing and altitude-aware collision. The new SF
minimap is generated from the site's road graph and terrain heightmap; district names come from its
graph (`NOB HILL — CALIFORNIA STREET`). Spawn is on California Street at Nob Hill. The loading bar follows
the site's real startup and spawn-tile loading, not a fixed timer.

Note: `dist/index.html` still needs the `dist/bikenyc/`, `dist/sf/`, `dist/models/` and `dist/cities/`
folders next to it when served. Both embedded city datasets are third-party assets; check their licences
before redistributing.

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
- `src/world/CityBuilder.ts` — legacy city generation, colliders, elevated surfaces
- `src/world/ProceduralTextures.ts` — all canvas-drawn textures and the environment cubemap
- `src/vehicle/SupercarModel.ts` — car geometry and the staged wing transformation
- `src/components/SupercarAvionicsHud.tsx` — HUD
