import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const src = fs.readFileSync(new URL('../scripts/toronto-facade-stream.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { FacadeStream } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const live = new Set();
const uploads = [];
const tiles = new FacadeStream(950, c => {
  const x = c.min[0]; assert.deepEqual([...c.positions], [x, 2, 3, 4]);
  assert.deepEqual([...c.indices], [0, 2, 1]); assert.ok(!live.has(x));
  live.add(x); uploads.push(x); return { x };
}, m => assert.ok(live.delete(m.x)));
for (const x of [0, 800, 3200]) {
  const positions = Float32Array.of(x, 2, 3, 4), indices = Uint32Array.of(0, 2, 1);
  tiles.remember({ min: [x, 0, 0], max: [x + 80, 30, 80], positions, indices, far: false });
  positions.fill(99); indices.fill(99); // The upstream worker is free to release its original arrays.
}
await tiles.spawn({ x: 0, z: 0 });
assert.deepEqual([...live], [0, 800]);
const move = async (x, y = 0) => { tiles.update({ x, y, z: 0 }); await new Promise(resolve => setImmediate(resolve)); };
await move(2100, 450); assert.ok(live.has(3200), 'altitude widens the circle');
await move(3300); assert.deepEqual([...live], [3200]);
await move(0); assert.deepEqual([...live], [0, 800]);
assert.equal(uploads.filter(x => x === 0).length, 2, 'evicted tiles restore exactly');
tiles.update({ x: 3300, z: 0 }); tiles.stop();
await new Promise(resolve => setImmediate(resolve)); assert.ok(!live.has(3200), 'no upload after teardown');

// Download tiles are parsed only after the whole response arrived.
globalThis.fetch = async url => {
  if (url !== '/tiles/good.bin') return { ok: false, status: 404 };
  return { ok: true, async arrayBuffer() {
    const data = new ArrayBuffer(28);
    new Float32Array(data, 0, 4).set([9, 8, 7, 6]);
    new Uint32Array(data, 16).set([0, 1, 2]);
    return data;
  } };
};
const got = [];
const net = new FacadeStream(950, c => { got.push([...c.positions]); return c; }, () => {});
net.file({ min: [0, 0, 0], max: [10, 10, 10], path: '/tiles/good.bin', size: 28, split: 16 });
await net.spawn({ x: 0, z: 0 });
assert.deepEqual(got, [[9, 8, 7, 6]]);
const badSize = new FacadeStream(950, c => c, () => {});
badSize.file({ min: [0, 0, 0], max: [10, 10, 10], path: '/tiles/good.bin', size: 32, split: 16 });
await assert.rejects(badSize.spawn({ x: 0, z: 0 }), /incomplete/);
const missing = new FacadeStream(950, c => c, () => {});
missing.file({ min: [0, 0, 0], max: [10, 10, 10], path: '/tiles/missing.bin', size: 28, split: 16 });
await assert.rejects(missing.spawn({ x: 0, z: 0 }), /HTTP 404/);
console.log('facade-stream: spawn, flight, eviction, cache roundtrip, downloads, errors and cancellation passed');
