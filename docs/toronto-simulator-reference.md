# Toronto simulator — source reference and integration guide

Toronto in this game is the **actual city from
[hhaidar/toronto-simulator](https://github.com/hhaidar/toronto-simulator)**, not a
recreation. The repository is pinned at commit `f0db0261365f6f22b5fa933a2c11a40fd5dde26f`
(see `scripts/toronto-simulator-pin.txt`) and built with Bun into `public/toronto/`.

```
public/toronto/            production build of the repo (index.html + f/main.<hash>.js + f/…)
scripts/build-toronto-site.mjs   patches camera/progress/quality, tests, builds and copies dist/
scripts/toronto-simulator-extcam.patch   the source hooks we make (documented below)
scripts/toronto-simulator-pin.txt        upstream commit the build came from
src/world/TorontoCity.ts   CityWorld provider: physics, minimap, engine host, quality
```

**Rebuild**

```bash
node scripts/build-toronto-site.mjs path/to/toronto-simulator   # needs bun on PATH
```

The script applies these camera and progress hooks to the upstream source:

- `src/app/player.ts`: in `fly` mode, if `window.__extCam` exists, the PlayCanvas camera uses that
  position/yaw/pitch. Our chase camera writes `__extCam` every frame (`App.tsx → syncSiteCamera`),
  so the site renders around the supercar.
- `src/main.ts`: right after `new Simulation(...)`, `window.__torBoot = sim` exposes the simulator
  while `sim.load()` is still streaming so our loading screen can show `state.loading` /
  `state.loadingLabel` (the site only assigns `window.__sim` after loading completes).

The patch also synchronizes player position/yaw/pitch with the external camera, forwards that
orientation to world streaming in the same frame, and adjusts desktop quality floors.
The city geometry and texture assets remain upstream originals.
`cityOnly=1` additionally skips audio construction and far-traffic GPU objects/shader warmups.
Near simulation initialization stays because it also prepares visible static world content.
`__aeroMotionScale` trims internal render scale by at most 8% at extreme speed without changing
geometry LOD or output reconstruction; see [loading-optimization.md](loading-optimization.md).

**Licence / credit**: Toronto Simulator License 1.0 (AGPL-3 terms plus a no-violence clause).
`public/toronto/LICENSE.txt` and `CREDITS.md` ship with the build. The city picker and README
show the required credit: *“Based on Toronto by Houssam Haidar”* with a link to the repository.
Read the licence before distributing — it restricts violent uses.

**Runtime shape (city-only, no iframe HUD)**

- URL: `toronto/index.html?ui=0&mode=fly&cityOnly=1&x=-15.2&z=-536.98&yaw=-1.575&weather=clear&season=summer&hour=14&clock=0&quality=auto`
  (`device` is not passed: the engine's own `src/shared/device.ts` detection then treats phones
  and tablets as `LEAN`, which enables its pocket mode — lower quality-rung cap, memory cut-off
  guard, smaller crowd budgets — while computers keep the desktop profile).
- The site exposes `window.__sim` (the `Simulation` object) once loading finishes and
  `window.__torBoot` (the same object) while it loads; the loader reads the live state from
  `__torBoot ?? __sim`. We read:
  - `sim.state.{ready, loading, loadingLabel, street, nearby, quality, level, counts}`
  - `sim.world.{collider, buildings, streets, sim, crowd, fleet, farTraffic, heightAt}`
  - `sim.setQuality(q)`, `sim.setVolume(v)`, `sim.toggleMute()`
- Physics queries (`TorontoCity.ts`): `world.collider.kindAt(x,z)` (water/grass/lot/deck kinds),
  `collider.ground(x,z)`, `collider.move(x,z,dx,dz,radius,top,bottom)`; building footprints
  (`world.buildings.buildings[].outer/y0/y1`) are indexed on our side for roofs and
  `resolveVehicle`; the minimap is drawn from `world.streets.edges`.
- City-only: `TorontoCity.disableNpcs()` sets `sim.peds.count = 0`,
  `sim.vehicles.count = 0`, replaces `sim.update` with a no-op, zeroes `world.crowd.max` /
  `world.fleet.max`, disables `world.farTraffic.on` and mutes audio. Everything static (city,
  trees, lamps, signs, furniture, food trucks) stays.
- WebGPU is required by the upstream engine (`src/app/engine.ts` requests
  `pc.DEVICETYPE_WEBGPU`). Our loader checks `navigator.gpu` and shows a clear message otherwise
  (Chrome, Edge, Safari 26+; on iPhone/iPad that means iOS 26+ — older iOS has no WebGPU).

**Graphics quality**: Toronto's own `sim.setQuality('auto' | 'performance' | 'balanced' | 'ultra')`
(`src/app/quality.ts`). Our settings bar maps 1:1 onto it (`src/quality.ts`). Two details matter:

- `sim.setQuality()` resets calibration and temporal reconstruction. The host calls it only when
  the requested setting changes. This avoids an unnecessary reset; it alone did not fix the blur.
- The unmodified desktop Auto ladder fell to rung 0 (520×290 at 1366×768, `lod: 1.8`) during
  testing. Desktop Auto now uses rungs 6–10, preserving `lod <= 1` and at least 0.7 render scale;
  Balanced holds rung 6. The existing governor can reduce frame cadence under sustained load.
  Cached low-rung guesses and setting transitions are clamped to preset bounds.
  Performance (0–5) and Ultra (5–10) retain their upstream presets. Phone/tablet presets remain
  unchanged because their caps protect graphics memory; they can still use lower-resolution rungs.

---

## How the upstream repo is organised

| Area | Where |
| --- | --- |
| Entry / URL switches | `src/main.ts` |
| Simulation loop, host API (`SimApi`) | `src/app/simulation.ts` (~all `sim.*` methods) |
| World build + per-frame updates | `src/app/world.ts` (`World.build`, `World.update`) |
| Player / camera (walk, fly, drive) | `src/app/player.ts` (our patch lives here), `src/drive/` |
| Weather, time, seasons, moods | `src/app/director.ts`, `src/shared/env.ts`, `src/render/sky/` |
| Pedestrian + vehicle simulation | `src/sim/` (notably `ctx.ts`, `peds.ts`, `traffic.ts`, `far.ts`), assembled by `src/app/modules.ts → createSim` |
| Rendering people / cars | `src/world/crowd.ts`, `src/app/living.ts` (`Fleet`), `src/app/riders.ts`, `src/world/index.ts` |
| City data (baked) | `public/data/*.json|bin` built by `tools/data/*.ts` |
| Models / landmarks (procedural) | `src/models/…` (426 files), built by `tools/` |
| WebGPU shaders | `src/render/wgsl/*.wgsl`, `src/render/*.ts` |
| Audio | `src/audio/`, `public/audio/` |

The game exposes a rich API on the `Simulation` instance. From our parent page (same origin) it
is simply `const sim = iframe.contentWindow.__sim`.

---

## Weather

- Kinds: `WEATHER_KINDS = ['clear','fair','overcast','drizzle','rain','storm','fog','flurries','snow','blizzard']`
  (`src/shared/env.ts`).
- State: `sim.director.env` / `sim.state.env` — `hour, day, date, season, time, cloud, storm,
  rain, snow, wet, puddle, snowCover, fog, wind, windDir, flash, temperature, sunDir, moonDir,
  moonPhase, night, mood`.
- API (already wired through to the renderer/NPCs):
  - `sim.setWeather('rain')` — picks a preset, eases towards it in the director.
  - `sim.director.setWeather('rain', true)` — jump straight to it.
  - `sim.setWeather('auto')` — seasonal automatic cycling (next change after 40 s, then random
    every 170–370 s; odds depend on the season).
- Snowy kinds switch the season to winter automatically; rainy kinds switch winter → spring.
- Renderer effects: clouds/fog, rain streaks, wet roads/reflections/puddles, snow cover, wind
  gusts, lightning (`storm > .75 && rain > .5`), sky/sun colour.
- From the game UI, for example:
  ```ts
  const sim = (siteFrameRef.current?.contentWindow as any).__sim;
  sim?.setWeather('rain'); // or 'auto'
  ```
  Rain/snow look great at night (see `hour` below). The director keeps updating while our
  chase camera drives `__extCam`, so transitions play normally.

## Time of day

- `sim.setHour(h)` sets `director.env.hour` (0–24 float). `sim.setClockRate(rate)` sets
  simulated seconds per real second (default 20; the URL param `clock=0` freezes it).
- Each frame the director advances `hour += dt * clockRate / 3600`; wrapping midnight rolls the
  day/date. Sun/moon direction, shadows, night lighting, lamps, window lights and sky colour
  follow `env.hour`/`env.night`.
- `sim.setMood('golden' | 'hazy' | 'burning' | 'violet' | 'auto')` grades the sky (evening).
- URL switches: `?hour=20&clock=60` etc.

## Seasons

- `Season = { Spring: 0, Summer: 1, Autumn: 2, Winter: 3 }` (`src/shared/env.ts`).
- `sim.setSeason(Season.Autumn)` (or the numeric value) — updates foliage colours (trees have
  seasonal textures in `src/world/planting.ts`), temperature tables, weather odds, snow, and
  calls `director.anyDay()` for a fitting day of year.
- URL switch: `?season=autumn`.
- Weather presets can override the season (see Weather).

## Pedestrians (NPCs on foot)

- Simulation: `src/sim/peds.ts`, driven by `src/sim/ctx.ts`; the packed buffers (SoA typed arrays)
  are exposed as `sim.peds` / `world.sim.peds`: fields `count, id, x, y, z, yaw, speed, action
  (ACT), dist, look, flags (PFLAG), who` … `maxPeds` is set in `World.MAX_PEDS` (`world.ts`:
  640 desktop / 130 lean, × `MOST`).
- Rendering: `world.crowd` (`src/world/crowd.ts`, class `Crowd`) — skinned playable people on the
  GPU. `crowd.update(peds, …)` draws `min(peds.count, max)` people; in our build `max` is
  `World.MAX_PEDS + SEATS + BELOW`.
- In our build they are off via `disableNpcs()` in `src/world/TorontoCity.ts`:
  ```ts
  w.sim.peds.count = 0;
  w.sim.update = () => {};   // stops both pedestrians and traffic
  w.crowd.max = 0;
  ```
  Note `crowd.max` and `fleet.max` are constructor parameters stored as plain properties on the
  built JS (measured in the built engine: counts go to 0 and draw calls drop 824 → 579, triangles
  2.81M → 2.55M).
- To turn pedestrians back on (lighter version): keep `sim.update` running, restore
  `w.crowd.max`, stop zeroing `peds.count`, and keep `vehicles.count = 0` + `fleet.max = 0` +
  `farTraffic.on = false` if you only want people. Removing the no-op `sim.update` is required —
  it is what advances the crowd (`sim.step` moves peds; `World.update` repacks them).
- Cost measured in the built engine at the spawn view (1280×720, headless Chrome on Intel Arc
  130V): 573 people + 327 vehicles added ~9% triangles (2.55M → 2.81M) and 245 draw calls
  (579 → 824), plus the simulation CPU each frame. The simulation can run 60 FPS on this GPU at
  the site's auto quality (reported 56.7 FPS in the free-camera test) — slower machines will
  drop a quality rung through the site's own ladder.
- Gotchas for the flying supercar: the site's crowd reacts to its *walker* camera
  (`World.greet` → `sim.setPlayer` only when `cam.walking`), so in fly mode people do not dodge
  the car. There is no collision between our supercar and peds. Good next step: when re-enabling,
  add a soft obstacle or small positional check from `sim.peds` in `TorontoCity.queryObstaclesNear`
  if you want them to react.

## Cars, streetcars, buses, cyclists (vehicles)

- Simulation: `src/sim/traffic.ts` (+ `lanes.ts`, `works.ts`) produces `sim.vehicles`
  (`count, id, type, x, y, z, yaw, pitch, roll, speed, steer, lights, flags, …`); `sim.far.ts`
  keeps distant traffic cheap (`world.farTraffic`).
- Rendering: `world.fleet` (`src/app/living.ts`, class `Fleet`) draws instanced cars/trams/buses
  with lights and doors; `world.riders` (`src/app/riders.ts`) draws cyclists; `world.metro`
  runs the subway; `world.trucks` are the food trucks (static in our build).
- Capacity: `World.MAX_VEHICLES = 520` (desktop) / 240 (lean), `MAX_PEDS = 640 / 130`.
  `Fleet.update(vehicles, …)` draws `min(vehicles.count, fleet.max)`.
- Re-enable: skip the vehicle zeroing in `disableNpcs()` (don't set `vehicles.count = 0`,
  `fleet.max` stays intact, don't turn `farTraffic.on = false`, keep `sim.update`). Keep the
  `crowd` off for a cheaper traffic-only city.
- Collision: the site does not know about our car's body, and `World.update` only populates
  `collider.movers` for walking/driving modes (`cam.walking` / `cam.driving`). In fly mode
  vehicles are visual. If you want crashes, read `sim.vehicles` near the car in
  `TorontoCity.queryObstaclesNear`/`resolveVehicle` and add temporary barrier boxes (or use
  `world.collider.move` with their AABBs). Parked cars/knocked props are not simulated as
  physics for us either.

## Other systems worth knowing

- Signals: `world.signals(cam)` lights traffic lights from the sim; works without changes.
- Weather-reactive NPC gear (umbrellas, snow dusting) lives in `Crowd` and is automatic once
  people are re-enabled.
- Audio: `sim.setVolume(0..1)` / `sim.toggleMute()`; `src/audio/` builds a live mix (traffic,
  crowd, birds, rain). We mute it in city-only mode.
- Photo mode: `sim.setPhoto(true)` freezes the world; screenshot: `sim.capture()`.
- Places / teleports: `sim.goTo('cityhall')` (ids in `src/app/places.ts`) and
  `sim.travel(...)`.
- URL switches (`src/main.ts`): `x, z, y, yaw, pitch, mode=walk|fly|tour`, `hour`,
  `weather`, `season`, `day`, `weekday`, `date`, `mood`, `clock`, `quality=auto|performance|balanced|ultra`,
  `scale`, `out`, `view`, `look`, `ui=0`, `place=<id>`, `debug`.
- Quality: `sim.setQuality(q)` changes render resolution/LOD rungs (see `src/app/quality.ts`
  `LADDER` and presets). `sim.state.level` is the current adaptive level.
- Performance tips if you add systems: keep `quality` smaller (our Performance preset),
  re-enable people first and traffic later, or reduce `World.MAX_VEHICLES`/`MAX_PEDS` at build
  time in the upstream repo before running `scripts/build-toronto-site.mjs`.

## Known limits of our integration

- WebGPU-only (upstream requirement); older Safari or iOS before 26 has no WebGPU and gets the
  loading error message with a way back to the city picker.
- In the site's `mode=fly` the camera is free; our provider only uses `world.collider`,
  building footprints, and `world.streets` for the minimap. Rooftops/terrain heights are fine;
  elevated decks are treated as ground from `collider.ground` (elevated Gardiner works because
  the site's collider knows its decks; under-deck driving is not modelled separately).
- Food trucks remain visible as static props; pedestrians/vehicles are disabled (see above).
- Our chase camera has no roll; the site camera takes `yaw`/`pitch` only.
