# City mirrors — what is embedded and how it was verified (2026-12-25)

All three cities run the real city engine underneath the game's WebGL canvas (the car, HUD,
physics and minimap stay in this repo):

| City | Engine embedded | Location | Size |
| --- | --- | --- | --- |
| Manhattan | BikeNYC (bikenyc.netlify.app) | `public/bikenyc/` + `public/models/…` | 97 MB |
| San Francisco | RideAroundSF (ridearoundsf.com) | `public/sf/` | 124 MB |
| Toronto | toronto-simulator built from GitHub | `public/toronto/` | 304 MB |

Each iframe is same-origin, drawn beneath a transparent Three.js canvas (`App.tsx`), and receives
the camera pose through a small hook (`__extCam`; SF uses its public `scoot.ctx.cameraman`).
Nothing is downloaded from the original sites at runtime.

## Manhattan — BikeNYC mirror

- `public/bikenyc/index.html` is the site page with a BikeNYC camera hook (`__extCam`) and exposes
  `__siteCtx` / `__fw`. `SITE_FRAME_PATH` disables the non-city systems through its own URL
  switch: `no=cars,traffic,crowd,people,bike,ride,tricks,rider.body,rider.motion,sound,credits,ui,film,eggs,clutter,rooms,boats,tram,wires`.
- File manifest: `__fwFiles` in `index.html` lists 802 entries. 557 exist locally. The 245 that
  do not are exactly the parts of the disabled systems: `audio/*` (176), phone-tier `phone/*`
  (68) and `people/colour.avif` (1). Nothing an enabled desktop feature asks for is missing.
- In-game check (headless Chrome, 1366×768, Intel Arc 130V): loaded in 18.5 s, **zero missing
  requests** (only the site's `favicon.ico`), HUD `WEST VILLAGE — PERRY STREET`, ~47 FPS.
- Quality hook: `__siteCtx.quality.ratio` + `resize` → renderer pixel ratio (verified: 1.5 auto →
  0.7 Performance → 1.0 Balanced → 2 Ultra → 1.5 Auto; canvas 1366×768 → 956×537 at Performance).

## San Francisco — RideAroundSF mirror

- `public/sf/index.html` wraps the site build `r/d00dbeec96/` (base href, hidden site UI) and
  loads the site's real `assets/index-CO8NRnMx.js` and its lazy chunks/workers. Its own
  `skip=journey,rider,sound,guide,phone,cars,people,wheels,cab,camps,wear,tags,market,life,trail,yards,fuel,freeway`
  list leaves the city, terrain, buildings, trees and street furniture in place.
- Completeness check against the captured live site (2026-12-23):
  - all 58 asset/stylesheet references in the live HTML exist in the mirror;
  - all 57 hashed chunks/fonts referenced by `index-CO8NRnMx.js` exist;
  - `world/index.json` lists **2,254 tiles** and `world/tiles/` contains exactly those 2,254
    files (80.2 MB; `world/graph.bin` 600 KB and `world/far.bin` 1.39 MB also present);
  - the only binary edits are the mirror wrapper (`public/sf/index.html`) and one patched tile
    (`world/tiles/10_-9.bin`, the Stockton St/2688,-2253 smoothing from the earlier fix).
- REA inspection (Chrome DevTools Protocol, `inspect_web_page` on `http://localhost:5173/?city=sf`,
  evidence `ev_9d9a6191f85962b34348341c8405bbbed1a9528349541ab182b3b1d2178451c3`): the page loads 86
  scripts; the inner frame is `/sf/index.html?skip=…&at=2590.68,-2457.59,81&q=high` and all
  SF scripts come from `http://localhost:5173/sf/r/d00dbeec96/assets/…` (e.g.
  `clear-BucWk8hK.js`, …). `analyze_web_bundle` was attempted on the same target but the REA
  process ran out of memory on Three.js + the SF bundle; the passive inspection evidence above
  is the retained result. `ev_64628f90…` is the REA target listing of the live site.
- In-game check: loaded in 11–22 s, **zero missing requests** (except favicon), HUD
  `NOB HILL — CALIFORNIA STREET`, 49 FPS.
- Quality hook: the site's own governor `scoot.ctx.governor.pick('low' | 'mid' | 'high' | '')`
  plus a `burn` multiplier for Ultra (verified: auto `mid` share .85 → Performance `low`
  .69 → Balanced `mid` .85 → Ultra `high` burn 1.25, pixel ratio 1.25 → Auto unfixed).
- **Live drift**: when checked on 2026-12-25 the live site had deployed a newer entry bundle
  (`assets/index-XewMsw2v.js`, plus renamed chunks) than the mirrored Dec-23 build
  (`index-CO8NRnMx.js`). Direct access to `ridearoundsf.com` from this machine was blocked at
  TLS by the ISP during verification (reader proxy and CDX snapshot were used to confirm the
  new hash), so the mirror was not re-downloaded. The mirrored build is complete and playable;
  re-mirror when the network allows. Tiles are addressed by grid coordinate
  (`world/tiles/<i>_<j>.bin`), so compare `world/index.json` after a re-mirror.

## Toronto — built from hhaidar/toronto-simulator

- Built from upstream commit `473a7c48f667218ecf96937d62ced18e2529701c` with one camera hook
  (`src/app/player.ts`, `scripts/toronto-simulator-extcam.patch`); see
  `docs/toronto-simulator-reference.md`. 1,749 files, 304 MB; the build is lazy-loaded the same
  way as on toronto.formandelement.com (hashed `f/…` files).
- In-game check: loads the real WebGPU city (spawn Queen St W beside Old City Hall), HUD
  `SHERATON CENTRE — QUEEN ST W`, zero missing files. Before disabling NPCs the engine reported
  573 people / 327 vehicles / 2.81 M triangles / 824 draws; city-only: 0 / 0 / 2.55 M / 579 draws.
  Load time was 33–37 s warm and ~59 s through the dev server on this machine.
- Quality hook: `sim.setQuality('auto' | 'performance' | 'balanced' | 'ultra')` (the site's own
  presets; verified live switching, render size 520×290 at the performance rung →
  848×476 at ultra).
- WebGPU required by the upstream engine; non-WebGPU browsers get a clear loading-screen error.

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
- Toronto's build is the largest (304 MB) because it ships the full production build of the
  upstream repo, including its credits/audio/assets. Trim `public/toronto/f/audio/` (9.8 MB) or
  `f/assets/loading/` (loading film, ~4 MB) in `scripts/build-toronto-site.mjs` if repository
  size matters; audio is muted in city-only mode, but leave it if you plan to re-enable sound.
