// Run with Bun against a local upstream checkout; output must be a new directory.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const [, , source, output] = process.argv;
assert(source && output, 'Usage: bun export.mjs UPSTREAM NEW_OUTPUT_DIR');
const load = name => import(pathToFileURL(resolve(source, 'src', name)).href);
const ids = ['city-hall', 'nathan-phillips-square', 'square-landings', 'old-city-hall'];
const start = performance.now();
const { share } = await load('workers/site.ts');
const { LANDMARKS } = await load('models/landmarks/index.ts');
const { materialTable } = await load('core/materials.ts');
const { paneKinds } = await load('models/landmarks/panes.ts');
const { pageIs } = await load('shared/at.ts');
const { LAND_PATH, setLand, landBase } = await load('shared/rise.ts');
assert.equal(LAND_PATH, '/data/land.json');
pageIs('https://offline.invalid/');
const land = await readFile(resolve(source, 'public/data/land.json'));
const expectedBase = JSON.parse(land).base;
assert(Number.isFinite(expectedBase));
let requests = 0;
globalThis.fetch = async url => {
  assert.equal(String(url), 'https://offline.invalid/data/land.json');
  requests++;
  return new Response(land);
};
const setupMs = performance.now() - start;
const buildStart = performance.now();
const landmarks = [];
for (const id of ids) {
  const index = LANDMARKS.findIndex(d => d.id === id);
  assert(index > 0, 'site share zero also lays the city ground');
  const { build, ...placement } = LANDMARKS[index];
  setLand(null); // Each share normally starts in a fresh worker.
  const before = performance.now();
  await share(index, LANDMARKS.length, { postMessage() {} }, ({ share }) => {
    assert.deepEqual(share.failed, []);
    assert.equal(share.marks.length, 1);
    const [[i, mark]] = share.marks;
    assert.equal(i, index);
    assert.equal(mark.id, id);
    assert.equal(landBase(), expectedBase); // Upstream otherwise permits a flat-land fallback.
    landmarks.push({ placement, mark });
    console.log(id, { nearTriangles: mark.geo.tris, farTriangles: mark.far.tris,
      ms: Math.round(performance.now() - before) });
  });
}
assert.equal(requests, ids.length);
assert.equal(landmarks.length, ids.length);
const buildMs = performance.now() - buildStart;
const district = { format: 1, landmarks, mats: materialTable(), paneKinds: paneKinds() };

// Save the exact used byte range of every buffer/view. Small scalar metadata stays JSON.
const chunks = [];
let bytes = 0;
const manifest = JSON.stringify(district, (_, v) => {
  if (typeof v === 'number') assert(Number.isFinite(v));
  if (!(v instanceof ArrayBuffer || ArrayBuffer.isView(v))) return v;
  const data = v instanceof ArrayBuffer ? Buffer.from(v) : Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  const ref = { $buffer: v.constructor.name, offset: bytes, bytes: data.length };
  chunks.push(data);
  bytes += data.length;
  return ref;
});
const dir = resolve(output);
await mkdir(dir);
await writeFile(join(dir, 'manifest.json'), manifest);
const binary = Buffer.concat(chunks);
await writeFile(join(dir, 'geometry.bin'), binary);

// Reopen the two files and compare every typed element, scalar, material and draw range.
const saved = await readFile(join(dir, 'geometry.bin'));
const constructors = { Uint8Array, Int8Array, Uint16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
let cursor = 0;
const restored = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'), (_, v) => {
  if (!v?.$buffer) return v;
  assert.equal(v.offset, cursor);
  cursor += v.bytes;
  assert(cursor <= saved.length);
  const ab = Uint8Array.from(saved.subarray(v.offset, cursor)).buffer;
  return v.$buffer === 'ArrayBuffer' ? ab : new constructors[v.$buffer](ab);
});
assert.equal(cursor, saved.length);
// JSON omits undefined object properties and writes -0 as 0; neither denotes a distinct optional field here.
function check(actual, expected) {
  if (expected instanceof ArrayBuffer || ArrayBuffer.isView(expected)) {
    assert.equal(actual.constructor, expected.constructor);
    const raw = v => v instanceof ArrayBuffer ? Buffer.from(v) : Buffer.from(v.buffer, v.byteOffset, v.byteLength);
    assert(raw(actual).equals(raw(expected)));
  } else if (expected && typeof expected === 'object') {
    assert.equal(Array.isArray(actual), Array.isArray(expected));
    const keys = Object.keys(expected).filter(k => expected[k] !== undefined);
    assert.deepEqual(Object.keys(actual), keys);
    for (const k of keys) check(actual[k], expected[k]);
  } else assert(actual === expected);
}
check(restored, district);
for (const { mark } of restored.landmarks) {
  for (const mesh of [mark.geo, mark.far, ...mark.pieces.flatMap(p => p.lods)]) {
    assert.equal(mesh.buf.byteLength, mesh.n * 28);
    const indices = (mesh.opaque?.length ?? 0) + (mesh.cut?.length ?? 0);
    assert.equal(indices, mesh.tris * 3);
    for (const stream of [mesh.opaque, mesh.cut]) if (stream) for (const i of stream) assert(i < mesh.n);
    const u16 = new Uint16Array(mesh.buf);
    for (let i = 12; i < u16.length; i += 14) assert(restored.mats[u16[i]]?.id === u16[i]);
  }
}
console.log({ verified: true, setupMs: Math.round(setupMs), buildMs: Math.round(buildMs),
  buffers: chunks.length, binaryBytes: bytes, manifestBytes: Buffer.byteLength(manifest),
  gzipBytes: gzipSync(binary).length + gzipSync(manifest).length, materials: district.mats.length,
  paneKinds: district.paneKinds.length, output: dir });
process.exit(0); // Imported worker modules keep browser message channels open in Bun.
