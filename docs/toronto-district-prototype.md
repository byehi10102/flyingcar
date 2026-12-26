# Offline prebuild: Queen Street / City Hall

The four contiguous civic landmarks can be prebuilt without a graphics device. This export calls the original `src/workers/site.ts:share` with one landmark per share and the original `public/data/land.json`. The desktop, downtown, fine-terrain worker performs its own pavement adjustment, terrain cuts, placement adjustments and mesh packing. No replacement geometry, extra quantization or LOD reduction is applied. This is the **landmark layer**, not all content visible from the square.

## Reproduce

From the project root, with Bun and the existing upstream dependencies installed:

```powershell
$up = "$env:LOCALAPPDATA/Temp/opencode/toronto-simulator"
$out = "$env:LOCALAPPDATA/Temp/opencode/queen-city-hall-$(New-Guid)"
bun.cmd scripts/toronto-district/export.mjs $up $out
```

The output directory must not already exist. The verified run used Windows, Bun 1.5.0 and the supplied upstream working tree at HEAD `f0db0261365f6f22b5fa933a2c11a40fd5dde26f` (with pre-existing local changes). Terrain is served from memory to the worker's fetch interface and its loaded base is checked. Outputs are `geometry.bin` and `manifest.json`. The manifest gives the byte offset, byte length and original typed-array class of each binary field; offsets need not be aligned. Copy a field to an aligned buffer before constructing a typed view, as the example reader does.

| Worker output | Near triangles | Far triangles | Generation + packing, ms |
|---|---:|---:|---:|
| Toronto City Hall | 28,094 | 3,519 | 424 |
| Nathan Phillips Square | 13,664 | 4,410 | 223 |
| Square landings | 514 | 162 | 105 |
| Old City Hall | 26,925 | 5,685 | 215 |

**Measured:** 3,964,314 binary bytes (21 buffers) plus 332,864 manifest bytes, or **4,297,178 bytes raw / 1,225,160 bytes** if each file is gzip-compressed separately. Compression was measured in memory. The final run took 3,041 ms for imports and input setup, then 973 ms for the four sequential shares including worker terrain decoding (before serialization/verification). This is offline work on one machine; neither number is a measured browser startup saving.

**Fidelity check:** the exporter reopens both files and recursively compares all buffers byte for byte against the in-memory worker outputs, including typed-array classes, and compares metadata, placement, material and pane tables. It independently checks the 28-byte vertex stride, triangle/index counts, index ranges and material references. It retains all 2,866 registered material definitions and 27 pane kinds, including unused definitions, to preserve the source numbering. Textures themselves remain external. No screenshot comparison was performed.

## Where this can be integrated

* On the WebGPU path, decode the files before `src/app/jobs.ts` adopts the workers' materials. Feed the reconstructed fine and far meshes, pieces, panes and placement metadata through the same paths. Keep `src/world/pack.ts:adopt` or its equivalent: material numbers are local to the registry that created them. The archive is a project-specific prototype, not glTF or a drop-in worker reply.
* A production substitution must also satisfy the original worker's earlier `pits` and `known` messages for terrain, simulations and rays, or leave those stages running. This archive captures the final marks, not those intermediate messages. Filter the four landmarks out of **drawing** when replacing them. Roads, generic facades, terrain mesh, traffic, pedestrians, lighting passes and the rest of the city still need their normal data paths. Key any production cache to generator, terrain, material/texture and format versions.
* For WebGL2 the mesh layout is usable in principle: float32 position at byte 0, signed normalized byte normal at 12, float32 UV at 16, unsigned-short material and part at 24/26; 16- and 32-bit element indices are supported. Integer shader attributes require `vertexAttribIPointer`. Keep opaque/cutout and special pane/hall/door draw ranges separate. This only addresses getting mesh data to a GPU.
* `src/app/engine.ts` requests only WebGPU and rejects a non-WebGPU device. The upstream renderer also uses WGSL, including custom hall glass, and compute passes such as `src/render/bc.ts`. A WebGL2 renderer needs GLSL material, lighting and glass paths, texture bindings and alternatives for required compute work. The next useful viability test is a fixed camera rendering this archive with the original textures, compared to a matching WebGPU frame. **No WebGL context, shader, draw call, frame time or visual parity was tested here.**
