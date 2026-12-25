# Toronto (toronto.formandelement.com) — REA findings

> Note (2026-12-25): Toronto now runs the actual engine built from
> https://github.com/hhaidar/toronto-simulator (pinned commit, built into `public/toronto/`).
> See `docs/toronto-simulator-reference.md` for the source-level reference guide and
> `docs/mirror-verification.md` for verification. The notes below were REA findings on the live
> site and remain accurate for weather/time-of-day logic and NPC behaviour; some internal names
> moved in the newer source (the new repo exposes `window.__sim` directly).

Investigated with REA (`inspect_web_page`, `analyze_web_bundle`) plus live WebGPU runtime
inspection, and by reading the shipped `f/main.<hash>.js` bundle. The game is a custom
WebGPU engine; there is no source map or external API.

## The actual 3D model

- The city is generated in-browser from packed, hashed data packs listed in the engine's
  embedded manifest (`var <name>={ "path": "<8-hex-hash>", ... }` in `main.js`):
  - `f/packed/data/buildings.*.bin` — building geometry definitions (12,377 building parts,
    with footprint rings and `y0`/`y1` heights; includes CN Tower etc.).
  - `f/packed/data/streets.*.bin` — 932 nodes / 1,491 road edges (names, classes, widths,
    tram flags) plus sidewalks, plazas, trees, lamps, signals, furniture, etc.
  - `f/packed/data/homes.bin`, `extras.bin`, `parking.bin`, `roadsigns.bin`, `signs.bin`.
  - `f/data/rise.*.json` (terrain/rise heightfield), `yards*.bin`, `footholds*.bin`,
    `harbour.*`, `parks`, `metro`, `patios`, `ways`, `art`, `murals`, `fences`, `market-art`,
    `horizon`, `buildings.json`, etc.
  - `f/workers/build|site|nature|land|extras|pictures.*.js` build tiles/meshes in workers;
    `f/textures/...`, `f/small/textures/...` and `f/cut/...` hold the texture atlases/rooms.
- The mirror in `public/toronto/` is the real site build (pinned `main.1cbd51ec.js` build and
  its matching manifest), including all manifest assets, workers, cut textures and data packs.
  Nothing is recreated: the embedded engine renders the same original scene/data.
- Integration patches to the mirrored engine (only):
  - `main.js` wrapper: when `window.__extCam` is set, the game camera is driven by our supercar
    camera (position + yaw + pitch) through the site's own fly-mode camera path.
  - `main.js` wrapper exposes `window.__torBoot = sim` during load so the loading bar can show
    the real `state.loading` / `state.loadingLabel`.
  - food trucks (`world.trucks`) are replaced with a no-op stub because the city is currently
    shown without cars/people. (Restore `new v9e(st,he,R.furniture.filter(...))` later when
    vehicles are wanted.)
- Runtime URL parameters found in `main.js`:
  - `ui=0` hides all site HUD/start-screen UI.
  - `x, z, yaw, pitch, y` (and `place`, `ll` via saved visits) choose the start spot.
  - `mode=walk|fly|tour` sets the player mode (`fly` is a no-clip camera mode).
  - `weather=...`, `hour=...`, `clock=...`, `season=...`, `day=...`, `weekday=...`,
    `date=...`, `mood=...`, `look=...`, `quality=auto|performance|balanced|ultra`,
    `scale`, `out`, `view`, `device=computer|phone|tablet`, `sheet=...`.
  - For this integration the iframe starts with
    `ui=0&device=computer&mode=fly&x=-15.2&z=-536.98&yaw=-1.575&weather=clear&season=summer&hour=14&clock=0&quality=auto`.

## Weather logic

- State lives in `sim.director.env` (live object; also `sim.state.env`):
  `hour, day, date, season, time, cloud, storm, rain, snow, wet, puddle, snowCover, fog, wind,
  windDir, flash, temperature, sunDir, moonDir, moonPhase, night, mood, draw`.
- Weather names (`director.weather`) are:
  `clear, fair, overcast, drizzle, rain, storm, fog, flurries, snow, blizzard`.
- There are preset tables (`wZ` for weather, season tables for odds/day/temperature). Presets
  define cloud/storm/rain/snow/fog/wind/temperature (e.g. `clear` cloud .08 wind 2.2;
  `rain` cloud .98 storm .5 rain .66 wind 6; `storm` wind 11.5 storm 1 rain 1;
  `snow` cloud .95 snow .6 temp -9.9; `blizzard` wind 13.5 snow 1 temp -13.9).
- `director.setWeather(name, jump)`:
  - `'auto'` enables automatic weather (`auto=true`, first change in 40 s); otherwise
    `auto=false`, and it adjusts season for winter-only (`flurries/snow/blizzard`) vs
    non-winter weather, `pick(name)` sets the target, and `jump()` immediately copies the
    preset's cloud/storm/rain/snow/fog/wind, wet/puddle/snowCover, temperature into `env`.
  - `director.update(dt)` smoothly interpolates `cur → preset` with exponential time constants
    (cloud/storm 9 s, fog 10 s, wind 6 s, temperature 20 s, rain/snow 5 s, wet 14–75 s,
    puddle 40–110 s, snow cover 55–400 s) and `wind` gets gusts; lightning flashes occur when
    storm > .75 and rain > .5 (random 5–14 s intervals, `strikes`, `flash`).
  - In `auto` mode it picks the next weather from season-specific odds after 170–370 s
    (rain/snow transitions are 0.25× less likely while already wet/snowy).
  - `settleTemperature(dt)` computes a target from season base + preset delta +
    daily cosine (`cos((hour-15)/24*2π)*4.5 - 1.5`) and eases `env.temperature`.
- Weather is consumed by the renderer/world from `director.env` (sky/fog clouds, rain/snow,
  wetness/reflections, puddles, snow cover, wind, night/lighting) and by NPC systems
  (umbrellas, snow dusting, lights). For the current city-only build we pin
  `weather=clear&clock=0&hour=14` for a stable daylight view; dynamic weather is not added yet.
- To add weather later, call the site API rather than recreating effects:
  `sim.setWeather(name)` (or `director.setWeather(name, true)` for an instant switch),
  `sim.setWeather('auto')` for automatic cycling, and read `sim.state.weather` / `sim.state.env`.

## Time of day logic

- `director.env.hour` is 0–24 (float). `director.clockRate` is the time scale:
  `hour += dt * clockRate / 3600` (default 20; `clock=0` freezes time; passing `clock` via URL
  calls `setClockRate`). When hour wraps past midnight `day`/`date` roll forward.
- `sim.setHour(h)`, `sim.setClockRate(rate)`, `sim.setSeason(index)` (0 Spring, 1 Summer,
  2 Autumn, 3 Winter), `sim.setWeather`, `sim.setMood`.
- Sun/moon are computed from day-of-year and hour (`zG(env)`): `env.sunDir`, `env.moonDir`,
  `env.moonPhase`, and `env.night` (smooth sun-elevation fade + storm darkening). Seasons set
  the base day and temperature table; `anyDay()` picks a season-appropriate day,
  `fairDay()` forces summer day 233–250 around 19:00.
- `mood` (`golden`, `hazy`, `burning`, `violet`, or auto) + `draw` select colour grading
  (`setMood`).
- The UI’s clock/weather readouts come from `state.env`; changing hour/time works by updating
  `director.env.hour`/`sim.setHour` (and clock rate) or the corresponding URL parameters.

## NPC logic

- `sim.world.sim` is the pedestrian/vehicle simulation (it is separate from rendering).
  It holds fixed-size typed arrays for `peds` (count/id/x/y/z/yaw/speed/action/dist/look/flags/
  who/mate/load/done) and `vehicles` (count/id/type/x/y/z/yaw/pitch/rock/roll/speed/dist/
  steer/tint/lights/flags), plus systems: `traffic, flow, far, patrol, trams, trains, buses,
  jams, kerb, loads, fares, entries, visits, hall, platforms, nights, heaps, parked, trail,
  walk, folk, works, wild, stalls, signal, etc.` `sim.maxVehicles = 520`.
- `sim.update(dt, view, env)`:
  - tracks camera movement; if not started or moved > 90 m it calls `warm(view, env)` which
    rebuilds the population around the new view. `warm` pre-simulates 24 hours of steps
    (`for (a=0; a<24; a+=0.1) { ctx.step(0.1); sim.step(0.1) }`) so traffic/pedestrians exist
    immediately after moving/teleporting.
  - advances a `crowdHour` clock toward `env.hour` (1/50 h per second) and `traffic.side`
    chooses sidewalk side by hour; this changes pedestrian/traffic density with time of day.
  - runs `step(dt)` in sub-steps (max 6, fixed timestep `Nct`), then `pack()` writes the
    buffers; also updates `wild` and `heaps`.
- Rendering is split into world systems updated every frame from the sim buffers:
  - `world.crowd` (pedestrians, skinned, max 770, 87 meshes, gestures/phones/umbrellas/leashes,
    snow dusting; `crowd.max` caps the drawn count).
  - `world.fleet` (cars/trucks/trams/buses, instanced models, headlights/boxes; max 520;
    `fleet.max` caps slots; sets dynamic lights and car boxes).
  - `world.riders` (cyclists/police bikes from vehicle type data), `world.farTraffic`
    (simplified distant traffic), `world.trucks` (food trucks), `world.stands` (hot-dog cart/
    stalls), `world.fair` (CNE area), `world.metro` (subway trains), `world.guests` (indoor
    visitors), `world.signals` (traffic lights reacting to traffic), `world.solidCars`
    (collision circles for walking against cars), `world.encounters`/`greet`/`serving`
    (interactions), etc.
  - `world.counts()` reports `{ people: sim.peds.count, vehicles: sim.vehicles.count,
    triangles, draws }`.
- Current city-only integration disables them (until NPCs are added later):
  `world.sim.update` no-op, `sim.peds.count = 0`, `sim.vehicles.count = 0`,
  `crowd.max = 0`, `fleet.max = 0`, `farTraffic.on = false`, food-truck stub, audio muted.
  Later, re-enable those caps / restore the food-truck initializer in `main.js` to bring the
  original crowd and traffic systems back, optionally controlled by hour/weather through the
  director state above.
