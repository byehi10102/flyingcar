# Agent TODO - NYC City/World Overhaul

## Current goal: use the imported real-data Manhattan model as the 3D city, drivable with the same supercar controls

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
- [x] New `groundRoadY` two-pass: reference street = nearest fronting candidate (within `half+6`) that never floats >6 m above local DEM (cut roads keep their ground, viaduct ramps can't front a sidewalk); ref-dominance boost; falloff `[half+6, half+14]`; DEM mix only when street coverage <1; prism outer now owner-flush (`wallSide`), outer wall extends down to terrain (cut walls never float the prism)
- [x] Terrain mesh, normals, `surface()` off-road fallback, portal-wall tops all read `groundRoadY` (+`SIDEWALK` where a surface is implied); prop/landmark bases use `net.groundRoadY(...) + SIDEWALK`
- [x] Verification: `tests/sidewalk-audit.mjs` (2,533 streets/39,436 segs, `AUDIT_MODE=old` replays the pre-fix rule) — visible-band steps >0.5 m down ~28×, band-vs-street p90 1.70→0.48 m, seam >0.5 m 3,764→3,436, big lateral steps >2 m 28,408→13,040; cross-sections in `tests/sidewalk-cross-sections.png`; `road-network`/`roads`/`signals`/`city-roads-audit` tests + `vite build` pass
- [x] Residual (data conflicts, not model bugs): duplicate ways with 7.4 m height offsets (W 155th), elevated-surface ramps where DEM sits below the ramp (Battery portal, Henry Hudson), Tudor City cliff — terrain now walls at the band edge instead of tilting the sidewalk
- [x] Coordinate verification: `tests/verify-audit-coords.mjs` — all 440 worst-spot records pass projection round-trip, lat/lon label, street identity, rendered-land, defect-reproduction, bbox checks (table: `tests/verified-defect-coordinates.md`); `tests/minimap-correspondence.mjs` — minimap px/py (HUD + renderer code paths, full and compact) round-trip to world x/z, coordinates exist as land/road ribbon in the 3D world, minimap strokes cover points on drawn streets, land fill matches `landAt` — 44/44 (visual: `tests/minimap-correspondence.png`)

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
