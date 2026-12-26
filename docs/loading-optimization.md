# City loading and motion quality

The first optimization milestone preserves the original city geometry, texture assets and
stationary quality presets. It does not provide a Toronto WebGL renderer yet.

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

The optimized Toronto path still requires WebGPU. A prebuilt district prototype is a separate
step toward WebGL2; original asset export does not by itself reproduce custom lighting/shaders.
Physical iPhone testing remains necessary. Keep static and moving street-level/flight comparisons
as acceptance gates before enabling any new renderer or geometry format for players.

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
