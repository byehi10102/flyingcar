# Coordinated traffic signals

## Intent
Make the existing mast-arm signals show real, coordinated phases and expose the same phase at each approach stop line. Opposite approaches move together; conflicting approaches never receive green together. Keep current driving, signal placement, collision, streaming, and prop breaking intact.

## Goals
- Red/yellow/green cycle at every generated signal head.
- One deterministic timing plan per signalized junction, shared by all its heads.
- Coordinated neighboring junctions using one city clock and a green-wave offset along the priority street.
- A query that reports an approach's current light and stop-line pose for present debugging and future traffic.
- Safe all-red clearance between conflicting phases.

## Non-goals
- No AI vehicles, pedestrian AI, player red-light enforcement, new dependencies, or changes to vehicle physics.
- No attempt to invent permissive/protected turn phases from incomplete OSM turn data.

## Timing and lane assignment
- 26-second cycle: priority group green 10 s, yellow 2 s, all-red 1 s; crossing group green 10 s, yellow 2 s, all-red 1 s.
- Choose the priority opposite arm pair deterministically from road class, width, and direction. Its parallel arms share group 0. The crossing opposite pair/axis shares group 1. Arms that cannot be assigned to a compatible axis remain red rather than receiving a conflicting green.
- Opposite arms therefore always have the same state, and the two groups can never be green simultaneously.
- Offset each junction by distance along its canonical priority direction divided by 12 m/s, modulo 26 s. This produces a deterministic green wave between neighboring junctions without requiring loaded neighbor chunks or runtime neighbor discovery.

## Implementation
- Add a small signal-timing module containing the phase constants, arm grouping, offset calculation, and stop-line query types/math.
- Split the existing signal geometry into a static body mesh and one instanced red/yellow/green lens mesh per chunk. Existing body instances and positions do not change.
- Evaluate each lens instance's group and junction offset in its material from the existing shared world clock. Only lens brightness changes; off lenses remain dark and visible. This avoids per-frame CPU matrix/instance updates and keeps newly streamed chunks synchronized automatically.
- Link the lens mesh as each signal collider's existing secondary mesh so knocking down or resetting a pole also removes/restores its lenses.
- Expose the nearest aligned approach's phase and stop-line pose through the city/world wrapper.

## Approaches considered
1. **Shared deterministic timing plus GPU lens phases (chosen):** no simulation state to reset, minimal frame cost, identical CPU query math, works across chunk streaming.
2. **CPU controller updating instance colors:** simpler shader, but adds a registry/update loop and work whenever chunks stream; no visual benefit over the chosen approach.
3. **Full AI traffic simulation:** rejected for this task by the selected scope; it is a separate feature with much larger runtime and testing cost.

## Verification
- Typecheck and production build.
- Exercise the timing function over complete cycles: no dual greens, opposite arms match, all-red clearance exists, offsets are deterministic.
- Inspect loaded junctions and lens instance metadata, advance the shared clock through both phases, and confirm rendered instances switch accordingly.
- Re-run driving/draw-call benchmarks and prop break/reset checks; preserve existing minimap, flight, collision, and mobile-control paths.
